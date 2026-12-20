import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma, Prisma } from '@gso/database';
import { createApp } from '../app.js';

describe('AI Gift Combo Builder Endpoint', () => {
  const app = createApp();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  function mockSampleCatalog() {
    vi.spyOn(prisma.branch, 'findFirst').mockResolvedValue({ id: 'branch-1' } as never);
    vi.spyOn(prisma.product, 'findMany').mockResolvedValue([
      {
        id: 'p-1',
        name: 'Oud Signature Luxury Perfume',
        slug: 'oud-perfume',
        shortDescription: 'Anniversary luxury perfume',
        description: 'For wife and husband',
        isCustomizable: false,
        tags: ['perfume', 'anniversary'],
        category: { id: 'c-1', name: 'Perfumes', slug: 'perfumes', parent: null },
        brand: null,
        images: [{ url: 'https://example.com/perfume.jpg' }],
        variants: [
          {
            id: 'v-1',
            sku: 'PERF-1',
            variantName: '100 ml',
            mrp: new Prisma.Decimal(1299),
            sellingPrice: new Prisma.Decimal(999),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(10) }],
          },
        ],
      },
      {
        id: 'p-2',
        name: 'Personalised LED Photo Frame',
        slug: 'led-frame',
        shortDescription: 'Custom anniversary frame',
        description: 'Romantic photo frame',
        isCustomizable: true,
        tags: ['frame', 'wife', 'anniversary'],
        category: { id: 'c-2', name: 'Photo Frames', slug: 'photo-frames', parent: null },
        brand: null,
        images: [],
        variants: [
          {
            id: 'v-2',
            sku: 'FRM-1',
            variantName: 'Standard',
            mrp: new Prisma.Decimal(999),
            sellingPrice: new Prisma.Decimal(799),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(8) }],
          },
        ],
      },
      {
        id: 'p-3',
        name: 'Giant Love Teddy Bear',
        slug: 'teddy',
        shortDescription: 'Soft gift for wife',
        description: 'Plush teddy bear',
        isCustomizable: false,
        tags: ['teddy', 'love'],
        category: { id: 'c-3', name: 'Teddy Bears', slug: 'teddy-bears', parent: null },
        brand: null,
        images: [],
        variants: [
          {
            id: 'v-3',
            sku: 'TED-1',
            variantName: '3 Ft',
            mrp: new Prisma.Decimal(1399),
            sellingPrice: new Prisma.Decimal(1199),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(5) }],
          },
        ],
      },
      {
        id: 'p-4',
        name: 'Floral Art Painting',
        slug: 'floral-painting',
        shortDescription: 'Decor painting',
        description: 'Handmade wall art',
        isCustomizable: true,
        tags: ['painting'],
        category: { id: 'c-4', name: 'Paintings', slug: 'paintings', parent: null },
        brand: null,
        images: [],
        variants: [
          {
            id: 'v-4',
            sku: 'PNT-1',
            variantName: 'Canvas',
            mrp: new Prisma.Decimal(599),
            sellingPrice: new Prisma.Decimal(499),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(12) }],
          },
        ],
      },
      {
        id: 'p-out',
        name: 'Out of Stock Watch',
        slug: 'sold-out-watch',
        shortDescription: 'Sold out',
        description: 'Zero stock',
        isCustomizable: false,
        tags: ['watch'],
        category: { id: 'c-5', name: 'Watches', slug: 'watches', parent: null },
        brand: null,
        images: [],
        variants: [
          {
            id: 'v-out',
            sku: 'W-OUT',
            variantName: 'Gold',
            mrp: new Prisma.Decimal(999),
            sellingPrice: new Prisma.Decimal(699),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(0) }],
          },
        ],
      },
    ] as never);
  }

  it('builds a valid hamper whose total never exceeds budget and excludes unavailable items', async () => {
    mockSampleCatalog();

    const res = await request(app).post('/api/v1/storefront/combo-builder').send({
      recipient: 'Wife',
      occasion: 'Anniversary',
      budget: 2300,
      variationSeed: 0,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const data = res.body.data as {
      budget: number;
      totalPrice: number;
      comboItems: Array<{ productId: string; price: number; availableQty: number }>;
    };
    expect(data.comboItems.length).toBeGreaterThanOrEqual(2);
    expect(data.totalPrice).toBeLessThanOrEqual(2300);
    expect(data.comboItems.every((i) => i.availableQty > 0)).toBe(true);
    expect(data.comboItems.some((i) => i.productId === 'p-out')).toBe(false);

    // Surprise Me variation returns another valid combo within budget
    const res2 = await request(app).post('/api/v1/storefront/combo-builder').send({
      recipient: 'Wife',
      occasion: 'Anniversary',
      budget: 2300,
      variationSeed: 1,
    });
    expect(res2.status).toBe(200);
    const data2 = res2.body.data as typeof data;
    expect(data2.totalPrice).toBeLessThanOrEqual(2300);
    const ids1 = data.comboItems.map((i) => i.productId).sort().join(',');
    const ids2 = data2.comboItems.map((i) => i.productId).sort().join(',');
    expect(ids2).not.toBe(ids1);
  });

  it('returns empty comboItems and honest lowestAvailablePrice when budget is lower than every stocked product', async () => {
    mockSampleCatalog();

    const res = await request(app).post('/api/v1/storefront/combo-builder').send({
      recipient: 'Friend',
      occasion: 'Birthday',
      budget: 200,
      variationSeed: 0,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.comboItems).toEqual([]);
    expect(res.body.data.totalPrice).toBe(0);
    expect(res.body.data.lowestAvailablePrice).toBe(499);
  });
});
