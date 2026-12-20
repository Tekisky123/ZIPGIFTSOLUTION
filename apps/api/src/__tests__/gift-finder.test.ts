import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma, Prisma } from '@gso/database';
import { createApp } from '../app.js';

describe('AI Gift Finder Endpoint', () => {
  const app = createApp();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects requests where maxBudget is smaller than minBudget', async () => {
    const res = await request(app).post('/api/v1/storefront/gift-finder').send({
      recipient: 'Wife',
      occasion: 'Birthday',
      minBudget: 2000,
      maxBudget: 500,
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('recommends up to 5 real in-stock products ordered by relevance and excludes out-of-stock items', async () => {
    vi.spyOn(prisma.branch, 'findFirst').mockResolvedValueOnce({ id: 'branch-1' } as never);
    vi.spyOn(prisma.product, 'findMany').mockResolvedValueOnce([
      {
        id: 'p-1',
        name: 'Royal Couple Analog Watch Gift Box',
        slug: 'royal-couple-watch',
        shortDescription: 'Luxury couple watch set for anniversary and wedding',
        description: 'Matched watches for wife and husband',
        isCustomizable: false,
        tags: ['watch', 'couple', 'anniversary', 'luxury'],
        category: { id: 'c-1', name: 'Watches', slug: 'watches', parent: null },
        brand: { name: 'GiftSolution' },
        images: [{ url: 'https://example.com/watch.jpg' }],
        variants: [
          {
            id: 'v-1',
            sku: 'WATCH-1',
            variantName: 'Rose Gold',
            color: 'Rose Gold',
            mrp: new Prisma.Decimal(2999),
            sellingPrice: new Prisma.Decimal(2499),
            discountPrice: new Prisma.Decimal(1999),
            inventoryBalances: [{ availableQty: new Prisma.Decimal(4) }],
          },
        ],
      },
      {
        id: 'p-2',
        name: 'Oud Signature Luxury Perfume',
        slug: 'oud-perfume',
        shortDescription: 'Long lasting fragrance gift',
        description: 'Luxury perfume for wife and anniversary',
        isCustomizable: false,
        tags: ['perfume', 'luxury'],
        category: { id: 'c-2', name: 'Perfumes', slug: 'perfumes', parent: null },
        brand: null,
        images: [{ url: 'https://example.com/perfume.jpg' }],
        variants: [
          {
            id: 'v-2',
            sku: 'PERF-1',
            variantName: '100 ml',
            color: null,
            mrp: new Prisma.Decimal(1299),
            sellingPrice: new Prisma.Decimal(999),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(6) }],
          },
        ],
      },
      {
        id: 'p-3',
        name: 'Personalised LED Wooden Photo Frame',
        slug: 'led-photo-frame',
        shortDescription: 'Custom photo frame with couple name',
        description: 'Customisable romantic anniversary gift',
        isCustomizable: true,
        tags: ['frame', 'romantic', 'custom'],
        category: { id: 'c-3', name: 'Photo Frames', slug: 'photo-frames', parent: null },
        brand: null,
        images: [],
        variants: [
          {
            id: 'v-3',
            sku: 'FRM-1',
            variantName: 'Standard',
            color: 'Walnut',
            mrp: new Prisma.Decimal(999),
            sellingPrice: new Prisma.Decimal(799),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(10) }],
          },
        ],
      },
      {
        id: 'p-out',
        name: 'Sold Out Teddy Bear',
        slug: 'sold-out-teddy',
        shortDescription: 'Out of stock gift',
        description: 'Unavailable item',
        isCustomizable: false,
        tags: ['teddy'],
        category: { id: 'c-4', name: 'Teddy Bears', slug: 'teddy-bears', parent: null },
        brand: null,
        images: [],
        variants: [
          {
            id: 'v-out',
            sku: 'TED-OUT',
            variantName: 'Pink',
            color: 'Pink',
            mrp: new Prisma.Decimal(1499),
            sellingPrice: new Prisma.Decimal(1199),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(0) }],
          },
        ],
      },
      {
        id: 'p-4',
        name: 'Grand Birthday Celebration Hamper',
        slug: 'birthday-hamper',
        shortDescription: 'Curated celebration hamper',
        description: 'Gift hamper box',
        isCustomizable: true,
        tags: ['hamper', 'birthday'],
        category: { id: 'c-5', name: 'Birthday Gifts', slug: 'birthday-gifts', parent: null },
        brand: null,
        images: [],
        variants: [
          {
            id: 'v-4',
            sku: 'HMP-1',
            variantName: 'Deluxe',
            color: null,
            mrp: new Prisma.Decimal(1799),
            sellingPrice: new Prisma.Decimal(1599),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(3) }],
          },
        ],
      },
      {
        id: 'p-5',
        name: 'Floral Wall Painting',
        slug: 'floral-painting',
        shortDescription: 'Home decor wall art',
        description: 'Decorative canvas',
        isCustomizable: false,
        tags: ['painting'],
        category: { id: 'c-6', name: 'Paintings', slug: 'paintings', parent: null },
        brand: null,
        images: [],
        variants: [
          {
            id: 'v-5',
            sku: 'PNT-1',
            variantName: 'Canvas',
            color: null,
            mrp: new Prisma.Decimal(699),
            sellingPrice: new Prisma.Decimal(499),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(7) }],
          },
        ],
      },
      {
        id: 'p-6',
        name: 'Executive Corporate Gift Kit',
        slug: 'corporate-kit',
        shortDescription: 'Office desk kit',
        description: 'Pen and diary',
        isCustomizable: false,
        tags: ['corporate', 'desk'],
        category: { id: 'c-7', name: 'Corporate Gifts', slug: 'corporate-gifts', parent: null },
        brand: null,
        images: [],
        variants: [
          {
            id: 'v-6',
            sku: 'CRP-1',
            variantName: 'Black',
            color: 'Black',
            mrp: new Prisma.Decimal(899),
            sellingPrice: new Prisma.Decimal(699),
            discountPrice: null,
            inventoryBalances: [{ availableQty: new Prisma.Decimal(5) }],
          },
        ],
      },
    ] as never);

    const res = await request(app).post('/api/v1/storefront/gift-finder').send({
      recipient: 'Wife',
      occasion: 'Anniversary',
      minBudget: 700,
      maxBudget: 2200,
      preferences: 'watch, romantic',
      styleTags: ['Luxury'],
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const recs = res.body.data.recommendations as Array<{
      productId: string;
      availableQty: number;
      withinBudget: boolean;
      rank: number;
    }>;
    expect(recs.length).toBe(5);
    expect(recs.every((r) => r.availableQty > 0)).toBe(true);
    expect(recs.some((r) => r.productId === 'p-out')).toBe(false);
    expect(['p-1', 'p-3']).toContain(recs[0]?.productId);
    expect(recs.slice(0, 3).map((r) => r.productId)).toEqual(
      expect.arrayContaining(['p-1', 'p-2', 'p-3']),
    );
    expect(recs[0]?.withinBudget).toBe(true);
  });
});
