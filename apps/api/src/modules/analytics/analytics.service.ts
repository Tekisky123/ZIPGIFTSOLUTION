import { prisma } from '@gso/database';
import { ResponseCache } from '../../config/cache.js';
import { computeProfitAndLoss } from '../finance/finance.service.js';

export type DatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'previous_month'
  | 'custom';

export function resolveDateRange(
  preset: DatePreset,
  customFrom?: Date,
  customTo?: Date,
  now = new Date()
): { from: Date; to: Date } {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  switch (preset) {
    case 'today':
      return { from: startOfDay(now), to: endOfDay(now) };
    case 'yesterday': {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      return { from: startOfDay(y), to: endOfDay(y) };
    }
    case 'last_7_days': {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      return { from: startOfDay(s), to: endOfDay(now) };
    }
    case 'last_30_days': {
      const s = new Date(now);
      s.setDate(s.getDate() - 29);
      return { from: startOfDay(s), to: endOfDay(now) };
    }
    case 'this_month':
      return {
        from: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0),
        to: endOfDay(now),
      };
    case 'previous_month':
      return {
        from: new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0),
        to: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999),
      };
    case 'custom':
      return {
        from: customFrom ? startOfDay(customFrom) : startOfDay(now),
        to: customTo ? endOfDay(customTo) : endOfDay(now),
      };
  }
}

export const AnalyticsService = {
  async getOwnerDashboard(params: {
    branchId?: string | null;
    preset: DatePreset;
    fromDate?: Date;
    toDate?: Date;
  }) {
    const { from, to } = resolveDateRange(params.preset, params.fromDate, params.toDate);
    const cacheKey = `analytics:owner:${params.branchId ?? 'ALL'}:${params.preset}:${from.toISOString().slice(0, 10)}:${to.toISOString().slice(0, 10)}`;

    return ResponseCache.getOrSet(cacheKey, 20_000, async () => {
    const now = new Date();
    const todayRange = resolveDateRange('today', undefined, undefined, now);
    const monthRange = resolveDateRange('this_month', undefined, undefined, now);

    const branchFilter = params.branchId ? { branchId: params.branchId } : {};

    const [
      periodOrders,
      todayAgg,
      monthAgg,
      pendingOrdersCount,
      totalProductsCount,
      balances,
      purchasesAgg,
      expenses,
      refundsAgg,
      branches,
    ] = await Promise.all([
      prisma.order.findMany({
        where: { ...branchFilter, status: { not: 'CANCELLED' }, createdAt: { gte: from, lte: to } },
        include: {
          items: true,
          createdBy: { select: { id: true, fullName: true } },
        },
      }),
      prisma.order.aggregate({
        where: {
          ...branchFilter,
          status: { not: 'CANCELLED' },
          createdAt: { gte: todayRange.from, lte: todayRange.to },
        },
        _sum: { grandTotal: true },
      }),
      prisma.order.aggregate({
        where: {
          ...branchFilter,
          status: { not: 'CANCELLED' },
          createdAt: { gte: monthRange.from, lte: monthRange.to },
        },
        _sum: { grandTotal: true },
      }),
      prisma.order.count({
        where: {
          ...branchFilter,
          status: {
            in: ['ORDER_PLACED', 'PAYMENT_VERIFICATION', 'ORDER_CONFIRMED', 'PROCESSING', 'PACKING'],
          },
        },
      }),
      prisma.product.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
      prisma.inventoryBalance.findMany({
        where: { ...branchFilter, variant: { deletedAt: null, product: { deletedAt: null } } },
        include: {
          variant: {
            select: {
              id: true,
              sku: true,
              lowStockThreshold: true,
              product: { select: { name: true } },
            },
          },
        },
      }),
      prisma.purchaseReceipt.aggregate({
        where: { ...branchFilter, status: 'POSTED', postedAt: { gte: from, lte: to } },
        _sum: { grandTotal: true },
      }),
      prisma.expense.findMany({
        where: { ...branchFilter, incurredDate: { gte: from, lte: to } },
        select: { amount: true, branchId: true },
      }),
      prisma.refund.aggregate({
        where: {
          ...(params.branchId ? { order: { branchId: params.branchId } } : {}),
          status: 'PROCESSED',
          createdAt: { gte: from, lte: to },
        },
        _sum: { amount: true },
      }),
      prisma.branch.findMany({
        where: { deletedAt: null, isActive: true },
        select: { id: true, code: true, name: true },
      }),
    ]);

    const todaySales = Number(todayAgg._sum.grandTotal ?? 0);
    const monthlySales = Number(monthAgg._sum.grandTotal ?? 0);
    const onlineSales = periodOrders
      .filter((o) => o.channel === 'ONLINE')
      .reduce((s, o) => s + Number(o.grandTotal), 0);
    const offlineSales = periodOrders
      .filter((o) => o.channel === 'POS')
      .reduce((s, o) => s + Number(o.grandTotal), 0);

    const grossSalesInclTax = onlineSales + offlineSales;
    const discountsTotal = periodOrders.reduce((s, o) => s + Number(o.discountTotal), 0);
    const gstCollected = periodOrders.reduce(
      (s, o) => s + Number(o.cgstTotal) + Number(o.sgstTotal) + Number(o.igstTotal),
      0
    );
    const cogsTotal = periodOrders.reduce((s, o) => s + Number(o.cogsTotal), 0);
    const returnsAndRefunds = Number(refundsAgg._sum.amount ?? 0);
    const expensesTotal = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const purchaseValue = Number(purchasesAgg._sum.grandTotal ?? 0);

    const pnl = computeProfitAndLoss({
      grossSalesInclTax,
      discountsTotal,
      gstCollected,
      returnsAndRefunds,
      cogsTotal,
      operatingExpenses: expensesTotal,
    });

    const inventoryValuation = balances.reduce(
      (s, b) => s + Number(b.onHandQty) * Number(b.avgLandedCost),
      0
    );
    const lowStockProducts = balances.filter(
      (b) => Number(b.availableQty) <= Number(b.variant.lowStockThreshold)
    ).length;

    // Product velocity aggregation
    const productStats = new Map<
      string,
      { variantId: string; sku: string; name: string; qtySold: number; revenue: number }
    >();
    const dailyMap = new Map<string, { date: string; online: number; pos: number }>();
    const employeeMap = new Map<string, { userId: string; name: string; bills: number; sales: number }>();
    const branchSalesMap = new Map<string, { orders: number; sales: number; expenses: number }>();

    for (const o of periodOrders) {
      const dayKey = o.createdAt.toISOString().slice(0, 10);
      const dayRow = dailyMap.get(dayKey) ?? { date: dayKey, online: 0, pos: 0 };
      if (o.channel === 'ONLINE') dayRow.online += Number(o.grandTotal);
      else dayRow.pos += Number(o.grandTotal);
      dailyMap.set(dayKey, dayRow);

      const brRow = branchSalesMap.get(o.branchId) ?? { orders: 0, sales: 0, expenses: 0 };
      brRow.orders += 1;
      brRow.sales += Number(o.grandTotal);
      branchSalesMap.set(o.branchId, brRow);

      if (o.createdBy) {
        const emp = employeeMap.get(o.createdBy.id) ?? {
          userId: o.createdBy.id,
          name: o.createdBy.fullName,
          bills: 0,
          sales: 0,
        };
        emp.bills += 1;
        emp.sales += Number(o.grandTotal);
        employeeMap.set(o.createdBy.id, emp);
      }

      for (const item of o.items) {
        const cur = productStats.get(item.variantId) ?? {
          variantId: item.variantId,
          sku: item.skuSnapshot,
          name: item.productNameSnapshot,
          qtySold: 0,
          revenue: 0,
        };
        cur.qtySold += Number(item.quantity);
        cur.revenue += Number(item.lineTotal);
        productStats.set(item.variantId, cur);
      }
    }

    for (const e of expenses) {
      const brRow = branchSalesMap.get(e.branchId) ?? { orders: 0, sales: 0, expenses: 0 };
      brRow.expenses += Number(e.amount);
      branchSalesMap.set(e.branchId, brRow);
    }

    const bestSellingProducts = Array.from(productStats.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const slowMovingProducts = balances
      .filter((b) => Number(b.onHandQty) > 0)
      .map((b) => ({
        variantId: b.variant.id,
        sku: b.variant.sku,
        name: b.variant.product.name,
        onHandQty: Number(b.onHandQty),
        qtySold: productStats.get(b.variant.id)?.qtySold ?? 0,
      }))
      .sort((a, b) => a.qtySold - b.qtySold)
      .slice(0, 10);

    const branchPerformance = branches.map((b) => {
      const stats = branchSalesMap.get(b.id) ?? { orders: 0, sales: 0, expenses: 0 };
      return {
        branchId: b.id,
        code: b.code,
        name: b.name,
        orders: stats.orders,
        sales: Number(stats.sales.toFixed(2)),
        expenses: Number(stats.expenses.toFixed(2)),
      };
    });

    return {
      period: { preset: params.preset, from: from.toISOString(), to: to.toISOString() },
      kpis: {
        todaySales: Number(todaySales.toFixed(2)),
        monthlySales: Number(monthlySales.toFixed(2)),
        onlineSales: Number(onlineSales.toFixed(2)),
        offlineSales: Number(offlineSales.toFixed(2)),
        totalOrders: periodOrders.length,
        pendingOrders: pendingOrdersCount,
        totalProducts: totalProductsCount,
        lowStockProducts,
        purchaseValue: Number(purchaseValue.toFixed(2)),
        inventoryValuation: Number(inventoryValuation.toFixed(2)),
        expenses: Number(expensesTotal.toFixed(2)),
        grossProfit: pnl.grossProfit,
        netOperatingProfit: pnl.netOperatingProfit,
      },
      dailyTrend: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      bestSellingProducts,
      slowMovingProducts,
      branchPerformance,
      employeePerformance: Array.from(employeeMap.values()).sort((a, b) => b.sales - a.sales),
    };
    });
  },
};
