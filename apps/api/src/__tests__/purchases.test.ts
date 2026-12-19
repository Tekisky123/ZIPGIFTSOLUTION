import { describe, expect, it } from 'vitest';
import { allocateLandedCosts } from '../modules/purchases/purchases.service.js';

describe('Phase 5: Supplier Landed Cost Allocation Engine', () => {
  it('allocates freight and other landed expenses proportionally across items', () => {
    const result = allocateLandedCosts(
      [
        { variantId: 'v1', receivedQty: 10, baseUnitCost: 100, gstRate: 18 }, // Base = 1000 (25%)
        { variantId: 'v2', receivedQty: 15, baseUnitCost: 200, gstRate: 12 }, // Base = 3000 (75%)
      ],
      400, // Freight (25% = 100 -> 10/unit; 75% = 300 -> 20/unit)
      200, // Other (25% = 50 -> 5/unit; 75% = 150 -> 10/unit)
      0
    );

    expect(result.subtotal).toBe(4000);
    expect(result.lines[0]?.allocatedFreightPerUnit).toBe(10);
    expect(result.lines[0]?.allocatedOtherPerUnit).toBe(5);
    expect(result.lines[0]?.effectiveLandedUnitCost).toBe(115);

    expect(result.lines[1]?.allocatedFreightPerUnit).toBe(20);
    expect(result.lines[1]?.allocatedOtherPerUnit).toBe(10);
    expect(result.lines[1]?.effectiveLandedUnitCost).toBe(230);

    // GST: 1000 * 18% = 180; 3000 * 12% = 360 => 540
    expect(result.gstTotal).toBe(540);
    // Grand Total: 4000 + 540 + 400 + 200 = 5140
    expect(result.grandTotal).toBe(5140);
  });
});
