import { prisma, Prisma } from '@gso/database';
import { AppError, ErrorCodes } from '@gso/shared';
import type { CreateExpenseInput } from '@gso/validations';
import { AuditService } from '../audit/audit.service.js';
import type { AccessTokenPayload } from '../auth/auth.crypto.js';

export interface PnlInputs {
  grossSalesInclTax: number;
  discountsTotal: number;
  gstCollected: number;
  returnsAndRefunds: number;
  cogsTotal: number;
  operatingExpenses: number;
}

export interface PnlReport {
  grossSalesInclTax: number;
  discountsTotal: number;
  gstCollected: number;
  returnsAndRefunds: number;
  netSalesExclTax: number;
  cogsTotal: number;
  grossProfit: number;
  grossMarginPercent: number;
  operatingExpenses: number;
  netOperatingProfit: number;
  netMarginPercent: number;
}

/**
 * Computes true ERP Profit & Loss accounting for discounts, GST output, returns/refunds,
 * exact COGS snapshots, and operating expenses.
 */
export function computeProfitAndLoss(input: PnlInputs): PnlReport {
  const netSalesExclTax = Number(
    Math.max(
      0,
      input.grossSalesInclTax - input.gstCollected - input.returnsAndRefunds
    ).toFixed(2)
  );
  const grossProfit = Number((netSalesExclTax - input.cogsTotal).toFixed(2));
  const grossMarginPercent =
    netSalesExclTax > 0 ? Number(((grossProfit / netSalesExclTax) * 100).toFixed(2)) : 0;
  const netOperatingProfit = Number((grossProfit - input.operatingExpenses).toFixed(2));
  const netMarginPercent =
    netSalesExclTax > 0
      ? Number(((netOperatingProfit / netSalesExclTax) * 100).toFixed(2))
      : 0;

  return {
    grossSalesInclTax: Number(input.grossSalesInclTax.toFixed(2)),
    discountsTotal: Number(input.discountsTotal.toFixed(2)),
    gstCollected: Number(input.gstCollected.toFixed(2)),
    returnsAndRefunds: Number(input.returnsAndRefunds.toFixed(2)),
    netSalesExclTax,
    cogsTotal: Number(input.cogsTotal.toFixed(2)),
    grossProfit,
    grossMarginPercent,
    operatingExpenses: Number(input.operatingExpenses.toFixed(2)),
    netOperatingProfit,
    netMarginPercent,
  };
}

export const FinanceService = {
  async listExpenseCategories() {
    return prisma.expenseCategory.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
  },

  async listExpenses(params: { branchId?: string | null; fromDate?: Date; toDate?: Date }) {
    return prisma.expense.findMany({
      where: {
        ...(params.branchId ? { branchId: params.branchId } : {}),
        ...(params.fromDate || params.toDate
          ? {
              incurredDate: {
                ...(params.fromDate ? { gte: params.fromDate } : {}),
                ...(params.toDate ? { lte: params.toDate } : {}),
              },
            }
          : {}),
      },
      include: {
        category: true,
        branch: { select: { code: true, name: true } },
        createdBy: { select: { fullName: true } },
      },
      orderBy: { incurredDate: 'desc' },
    });
  },

  async createExpense(input: CreateExpenseInput, actor: AccessTokenPayload, ip?: string | null) {
    const expenseNumber = `EXP-${Date.now().toString(36).toUpperCase()}`;

    const expense = await prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          expenseNumber,
          branchId: input.branchId,
          categoryId: input.categoryId,
          amount: new Prisma.Decimal(input.amount.toFixed(2)),
          gstInputAmount: new Prisma.Decimal(input.gstInputAmount.toFixed(2)),
          paymentMethod: input.paymentMethod,
          vendorName: input.vendorName,
          receiptUrl: input.receiptUrl,
          incurredDate: input.incurredDate,
          notes: input.notes,
          createdByUserId: actor.sub,
          approvedByUserId: actor.sub,
        },
        include: { category: true },
      });

      await tx.financialTransaction.create({
        data: {
          txNumber: `FT-${expenseNumber}`,
          branchId: input.branchId,
          txType: 'EXPENSE',
          accountBucket: 'OPEX',
          direction: 'DEBIT',
          amount: new Prisma.Decimal(input.amount.toFixed(2)),
          referenceType: 'EXPENSE',
          referenceId: created.id,
          createdByUserId: actor.sub,
        },
      });

      return created;
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: input.branchId,
      action: 'EXPENSE_RECORDED',
      entityType: 'Expense',
      entityId: expense.id,
      afterState: { expenseNumber, amount: input.amount },
      ipAddress: ip,
    });

    return expense;
  },

  async listFinancialLedger(branchId?: string | null, limit = 100) {
    return prisma.financialTransaction.findMany({
      where: branchId ? { branchId } : {},
      include: { branch: { select: { code: true, name: true } } },
      orderBy: { occurredAt: 'desc' },
      take: limit,
    });
  },

  async getProfitAndLoss(params: { branchId?: string | null; fromDate?: Date; toDate?: Date }) {
    const from = params.fromDate ?? new Date(new Date().setDate(new Date().getDate() - 30));
    const to = params.toDate ?? new Date();

    const [orders, refunds, expenses] = await Promise.all([
      prisma.order.findMany({
        where: {
          ...(params.branchId ? { branchId: params.branchId } : {}),
          status: { not: 'CANCELLED' },
          createdAt: { gte: from, lte: to },
        },
        select: {
          grandTotal: true,
          discountTotal: true,
          cgstTotal: true,
          sgstTotal: true,
          igstTotal: true,
          cogsTotal: true,
        },
      }),
      prisma.refund.findMany({
        where: {
          ...(params.branchId ? { order: { branchId: params.branchId } } : {}),
          status: 'PROCESSED',
          createdAt: { gte: from, lte: to },
        },
        select: { amount: true },
      }),
      prisma.expense.findMany({
        where: {
          ...(params.branchId ? { branchId: params.branchId } : {}),
          incurredDate: { gte: from, lte: to },
        },
        select: { amount: true },
      }),
    ]);

    const grossSalesInclTax = orders.reduce((s, o) => s + Number(o.grandTotal), 0);
    const discountsTotal = orders.reduce((s, o) => s + Number(o.discountTotal), 0);
    const gstCollected = orders.reduce(
      (s, o) => s + Number(o.cgstTotal) + Number(o.sgstTotal) + Number(o.igstTotal),
      0
    );
    const cogsTotal = orders.reduce((s, o) => s + Number(o.cogsTotal), 0);
    const returnsAndRefunds = refunds.reduce((s, r) => s + Number(r.amount), 0);
    const operatingExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);

    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      ...computeProfitAndLoss({
        grossSalesInclTax,
        discountsTotal,
        gstCollected,
        returnsAndRefunds,
        cogsTotal,
        operatingExpenses,
      }),
    };
  },

  async getGstReport(params: { branchId?: string | null; fromDate?: Date; toDate?: Date }) {
    const from = params.fromDate ?? new Date(new Date().setDate(1));
    const to = params.toDate ?? new Date();

    const [orders, purchaseReceipts, expenses] = await Promise.all([
      prisma.order.findMany({
        where: {
          ...(params.branchId ? { branchId: params.branchId } : {}),
          status: { not: 'CANCELLED' },
          createdAt: { gte: from, lte: to },
        },
        select: { cgstTotal: true, sgstTotal: true, igstTotal: true, grandTotal: true },
      }),
      prisma.purchaseReceipt.findMany({
        where: {
          ...(params.branchId ? { branchId: params.branchId } : {}),
          status: 'POSTED',
          postedAt: { gte: from, lte: to },
        },
        select: { gstAmount: true },
      }),
      prisma.expense.findMany({
        where: {
          ...(params.branchId ? { branchId: params.branchId } : {}),
          incurredDate: { gte: from, lte: to },
        },
        select: { gstInputAmount: true },
      }),
    ]);

    const outputCgst = orders.reduce((s, o) => s + Number(o.cgstTotal), 0);
    const outputSgst = orders.reduce((s, o) => s + Number(o.sgstTotal), 0);
    const outputIgst = orders.reduce((s, o) => s + Number(o.igstTotal), 0);
    const totalOutputGst = outputCgst + outputSgst + outputIgst;

    const inputGstPurchases = purchaseReceipts.reduce((s, r) => s + Number(r.gstAmount), 0);
    const inputGstExpenses = expenses.reduce((s, e) => s + Number(e.gstInputAmount), 0);
    const totalInputCredit = inputGstPurchases + inputGstExpenses;

    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      outputCgst: Number(outputCgst.toFixed(2)),
      outputSgst: Number(outputSgst.toFixed(2)),
      outputIgst: Number(outputIgst.toFixed(2)),
      totalOutputGst: Number(totalOutputGst.toFixed(2)),
      totalInputCredit: Number(totalInputCredit.toFixed(2)),
      netGstPayable: Number((totalOutputGst - totalInputCredit).toFixed(2)),
    };
  },

  async createDailyClosing(
    branchId: string,
    closingDate: Date,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const startOfDay = new Date(closingDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(closingDate);
    endOfDay.setHours(23, 59, 59, 999);

    const existing = await prisma.dailyClosingReport.findUnique({
      where: { branchId_closingDate: { branchId, closingDate: startOfDay } },
    });
    if (existing) {
      throw new AppError('Daily closing already locked for this date', 409, ErrorCodes.CONFLICT);
    }

    const [orders, payments, expenses, refunds] = await Promise.all([
      prisma.order.findMany({
        where: { branchId, status: { not: 'CANCELLED' }, createdAt: { gte: startOfDay, lte: endOfDay } },
      }),
      prisma.payment.findMany({
        where: { order: { branchId }, status: 'CAPTURED', paidAt: { gte: startOfDay, lte: endOfDay } },
      }),
      prisma.expense.findMany({
        where: { branchId, paymentMethod: 'CASH', incurredDate: { gte: startOfDay, lte: endOfDay } },
      }),
      prisma.refund.findMany({
        where: { order: { branchId }, status: 'PROCESSED', createdAt: { gte: startOfDay, lte: endOfDay } },
      }),
    ]);

    const posGrossSales = orders
      .filter((o) => o.channel === 'POS')
      .reduce((s, o) => s + Number(o.grandTotal), 0);
    const onlineGrossSales = orders
      .filter((o) => o.channel === 'ONLINE')
      .reduce((s, o) => s + Number(o.grandTotal), 0);
    const discountsTotal = orders.reduce((s, o) => s + Number(o.discountTotal), 0);
    const gstCollected = orders.reduce(
      (s, o) => s + Number(o.cgstTotal) + Number(o.sgstTotal) + Number(o.igstTotal),
      0
    );
    const cogsTotal = orders.reduce((s, o) => s + Number(o.cogsTotal), 0);
    const returnsTotal = refunds.reduce((s, r) => s + Number(r.amount), 0);
    const expensesCash = expenses.reduce((s, e) => s + Number(e.amount), 0);

    const cashCollected = payments
      .filter((p) => p.method === 'CASH')
      .reduce((s, p) => s + Number(p.amount), 0);
    const upiCollected = payments
      .filter((p) => p.method === 'UPI')
      .reduce((s, p) => s + Number(p.amount), 0);
    const cardCollected = payments
      .filter((p) => p.method === 'CARD')
      .reduce((s, p) => s + Number(p.amount), 0);

    const pnl = computeProfitAndLoss({
      grossSalesInclTax: posGrossSales + onlineGrossSales,
      discountsTotal,
      gstCollected,
      returnsAndRefunds: returnsTotal,
      cogsTotal,
      operatingExpenses: expensesCash,
    });

    const report = await prisma.dailyClosingReport.create({
      data: {
        branchId,
        closingDate: startOfDay,
        posGrossSales: new Prisma.Decimal(posGrossSales.toFixed(2)),
        onlineGrossSales: new Prisma.Decimal(onlineGrossSales.toFixed(2)),
        discountsTotal: new Prisma.Decimal(discountsTotal.toFixed(2)),
        returnsTotal: new Prisma.Decimal(returnsTotal.toFixed(2)),
        gstCollected: new Prisma.Decimal(gstCollected.toFixed(2)),
        cashCollected: new Prisma.Decimal(cashCollected.toFixed(2)),
        upiCollected: new Prisma.Decimal(upiCollected.toFixed(2)),
        cardCollected: new Prisma.Decimal(cardCollected.toFixed(2)),
        expensesCash: new Prisma.Decimal(expensesCash.toFixed(2)),
        cogsTotal: new Prisma.Decimal(cogsTotal.toFixed(2)),
        netOperatingProfit: new Prisma.Decimal(pnl.netOperatingProfit.toFixed(2)),
        closedByUserId: actor.sub,
      },
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId,
      action: 'DAILY_CLOSING_LOCKED',
      entityType: 'DailyClosingReport',
      entityId: report.id,
      afterState: report,
      ipAddress: ip,
    });

    return report;
  },
};
