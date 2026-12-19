import { describe, expect, it } from 'vitest';
import { computeProfitAndLoss } from '../modules/finance/finance.service.js';

describe('Phase 9: Financial Management & True P&L Engine', () => {
  it('computes net revenue, gross profit, margins, and net operating profit accounting for GST, returns & expenses', () => {
    const pnl = computeProfitAndLoss({
      grossSalesInclTax: 118000,
      discountsTotal: 2000,
      gstCollected: 18000,
      returnsAndRefunds: 5000,
      cogsTotal: 55000,
      operatingExpenses: 15000,
    });

    // Net sales excl tax = 118000 - 18000 - 5000 = 95000
    expect(pnl.netSalesExclTax).toBe(95000);
    // Gross profit = 95000 - 55000 = 40000
    expect(pnl.grossProfit).toBe(40000);
    // Net operating profit = 40000 - 15000 = 25000
    expect(pnl.netOperatingProfit).toBe(25000);
    expect(pnl.grossMarginPercent).toBe(42.11);
    expect(pnl.netMarginPercent).toBe(26.32);
  });
});
