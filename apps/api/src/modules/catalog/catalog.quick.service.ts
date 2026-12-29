import { prisma, Prisma } from '@gso/database';
import {
  AppError,
  ErrorCodes,
  formatSequentialGsSku,
  slugify,
} from '@gso/shared';
import type {
  QuickAddProductInput,
  QuickDuplicatesQuery,
  QuickSuggestInput,
} from '@gso/validations';
import { AuditService } from '../audit/audit.service.js';
import { ResponseCache } from '../../config/cache.js';
import { postOpeningStockMovement } from './catalog.opening-stock.js';

const COLOR_KEYWORDS = [
  'gold',
  'golden',
  'navy',
  'blue',
  'black',
  'white',
  'red',
  'pink',
  'rose',
  'silver',
  'brown',
  'walnut',
  'wooden',
  'wood',
  'cream',
  'ivory',
  'green',
  'yellow',
  'maroon',
  'purple',
];

const MATERIAL_KEYWORDS: Array<[string, string]> = [
  ['wooden', 'Wood'],
  ['wood', 'Wood'],
  ['brass', 'Brass'],
  ['glass', 'Glass'],
  ['crystal', 'Crystal'],
  ['ceramic', 'Ceramic'],
  ['resin', 'Resin'],
  ['leather', 'Leather'],
  ['velvet', 'Velvet'],
  ['acrylic', 'Acrylic'],
  ['metal', 'Metal'],
  ['marble', 'Marble'],
];

const STOPWORDS = new Set([
  'img',
  'image',
  'photo',
  'pic',
  'picture',
  'dsc',
  'pxl',
  'whatsapp',
  'screenshot',
  'copy',
  'final',
  'edit',
  'gift',
  'product',
  'item',
]);

function normalizeText(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9×x]+/g, ' ')
    .trim();
}

function tokenizeName(value: string): string[] {
  return normalizeText(value)
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function extractFilenameHints(rawName?: string): string[] {
  if (!rawName) return [];
  const base = rawName.split(/[\\/]/).pop() ?? rawName;
  const withoutExt = base.replace(/\.[a-z0-9]{2,5}$/i, '');
  // Ignore camera date/UUID tokens
  const cleaned = withoutExt
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ' ')
    .replace(/\b(?:img|vid|pxl|dsc|wa|screenshot)[_-]?\d+\b/gi, ' ')
    .replace(/\b\d{6,}\b/g, ' ');
  return cleaned
    .split(/[-_\s.]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !/^\d{5,}$/.test(t));
}

/**
 * Strips purchase cost fields from catalog/lookup payloads unless caller is authorized.
 */
export function sanitizeProductCostFields<
  T extends { variants?: Array<Record<string, unknown>> },
>(product: T, includePurchaseCost: boolean): T {
  if (includePurchaseCost || !Array.isArray(product.variants)) {
    return product;
  }
  return {
    ...product,
    variants: product.variants.map((variant) => {
      const rest = { ...variant };
      delete rest.purchasePrice;
      return rest;
    }),
  };
}

/**
 * Atomically allocates `count` unique sequential SKUs (e.g. GS-000001, GS-000002)
 * using PostgreSQL `gs_sku_seq` inside the active transaction, with DB collision check.
 */
export async function allocateNextGsSkus(
  tx: Prisma.TransactionClient,
  count: number
): Promise<string[]> {
  const allocated: string[] = [];
  const seen = new Set<string>();
  const hasRaw = typeof (tx as unknown as { $queryRaw?: unknown }).$queryRaw === 'function';

  let fallbackSeq = 1;
  if (!hasRaw) {
    const latest = await tx.productVariant.findMany({
      where: { sku: { startsWith: 'GS-' } },
      select: { sku: true },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
    for (const row of latest) {
      const m = /^GS-(\d+)$/.exec(row.sku);
      if (m) fallbackSeq = Math.max(fallbackSeq, Number(m[1]) + 1);
    }
  }

  for (let i = 0; i < count; i++) {
    let candidate = '';
    for (let attempt = 0; attempt < 25; attempt++) {
      let nextNum: number;
      if (hasRaw) {
        const rows = await tx.$queryRaw<Array<{ seq: bigint | number | string }>>`
          SELECT nextval('gs_sku_seq')::bigint AS seq
        `;
        nextNum = Number(rows[0]?.seq ?? 1);
      } else {
        nextNum = fallbackSeq++;
      }

      const sku = formatSequentialGsSku(nextNum);
      if (seen.has(sku)) continue;

      const [existingVar, existingBc] = await Promise.all([
        tx.productVariant.findUnique({ where: { sku }, select: { id: true } }),
        tx.barcode.findUnique({ where: { barcode: sku }, select: { id: true } }),
      ]);

      if (!existingVar && !existingBc) {
        candidate = sku;
        seen.add(sku);
        break;
      }
    }

    if (!candidate) {
      throw new AppError(
        'Unable to allocate a unique sequential SKU after retries',
        500,
        ErrorCodes.INTERNAL_ERROR
      );
    }
    allocated.push(candidate);
  }

  return allocated;
}

export const CatalogQuickService = {
  async suggestFromPhoto(input: QuickSuggestInput) {
    const categories = await prisma.category.findMany({
      where: { deletedAt: null, isActive: true },
      select: { id: true, name: true, slug: true, parentId: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey && input.dataUrl?.startsWith('data:image/')) {
      try {
        const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(input.dataUrl);
        if (match) {
          const mimeType = match[1]!;
          const b64 = match[2]!;
          const catSummary = categories
            .map((c) => `${c.id}:${c.parentId ? 'sub' : 'main'}:${c.name}`)
            .join('\n');
          const prompt = [
            'Analyze this gift shop product image. Return ONLY valid JSON with keys:',
            '{"productName": string|null, "categoryId": string|null, "color": string|null, "size": string|null, "material": string|null}.',
            'STRICT RULES: Only state details directly visible in the photo. Never guess prices, quantities, brand names, or unseen specifications. Pick categoryId from this list if clearly matching, else null:\n',
            catSummary,
          ].join(' ');

          const apiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      { text: prompt },
                      { inlineData: { mimeType, data: b64 } },
                    ],
                  },
                ],
                generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
              }),
            }
          );

          if (apiRes.ok) {
            const payload = (await apiRes.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) {
              const parsed = JSON.parse(text) as {
                productName?: string | null;
                categoryId?: string | null;
                color?: string | null;
                size?: string | null;
                material?: string | null;
              };
              const matchedCat = categories.find((c) => c.id === parsed.categoryId);
              const mainCat = matchedCat?.parentId
                ? categories.find((c) => c.id === matchedCat.parentId)
                : matchedCat;
              const subCat = matchedCat?.parentId ? matchedCat : null;
              return {
                source: 'gemini' as const,
                aiAvailable: true,
                suggestedName: parsed.productName ?? null,
                suggestedMainCategoryId: mainCat?.id ?? null,
                suggestedSubCategoryId: subCat?.id ?? null,
                visibleAttributes: {
                  color: parsed.color ?? null,
                  size: parsed.size ?? null,
                  material: parsed.material ?? null,
                },
                note: 'AI suggestions filled from visible photo details only (prices & specs left blank).',
              };
            }
          }
        }
      } catch {
        // Fall back safely to local offline cue matching without failing upload workflow
      }
    }

    // Free offline non-hallucinating cue matcher from filename / image hints only
    const tokens = extractFilenameHints(input.fileName ?? input.imageUrl);
    const lowerTokens = tokens.map((t) => t.toLowerCase());

    const sizeMatch = lowerTokens.find((t) => /^\d+[x×]\d+$/.test(t));
    const colorMatch = lowerTokens.find((t) => COLOR_KEYWORDS.includes(t));
    const matMatch = MATERIAL_KEYWORDS.find(([kw]) => lowerTokens.includes(kw))?.[1] ?? null;

    let bestSub: (typeof categories)[number] | null = null;
    let bestMain: (typeof categories)[number] | null = null;
    let bestScore = 0;

    if (lowerTokens.length > 0) {
      for (const cat of categories) {
        const catWords = tokenizeName(cat.name);
        let score = 0;
        for (const t of lowerTokens) {
          if (catWords.some((w) => w.includes(t) || t.includes(w))) {
            score += cat.parentId ? 3 : 2;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          if (cat.parentId) {
            bestSub = cat;
            bestMain = categories.find((m) => m.id === cat.parentId) ?? null;
          } else {
            bestMain = cat;
            bestSub = null;
          }
        }
      }
    }

    const humanName =
      tokens.length > 0 && !tokens.every((t) => STOPWORDS.has(t.toLowerCase()))
        ? tokens
            .map((t) => (/^\d+[x×]\d+$/i.test(t) ? t.toLowerCase() : t[0]!.toUpperCase() + t.slice(1).toLowerCase()))
            .join(' ')
        : null;

    return {
      source: 'offline-smart' as const,
      aiAvailable: Boolean(geminiKey),
      suggestedName: humanName,
      suggestedMainCategoryId: bestMain?.id ?? null,
      suggestedSubCategoryId: bestSub?.id ?? null,
      visibleAttributes: {
        color: colorMatch ? colorMatch[0]!.toUpperCase() + colorMatch.slice(1) : null,
        size: sizeMatch ? sizeMatch.replace(/x/gi, '×') : null,
        material: matMatch,
      },
      note: geminiKey
        ? 'Could not extract AI vision tags; suggested from file details without guessing prices.'
        : 'AI vision API not configured — smart suggestions use photo filename clues only. Enter product details & prices manually.',
    };
  },

  async findDuplicates(query: QuickDuplicatesQuery, includePurchaseCost: boolean) {
    const cleanName = query.name.trim();
    const tokens = tokenizeName(cleanName);
    const normColor = normalizeText(query.color);
    const normSize = normalizeText(query.size);

    const orClauses: Prisma.ProductWhereInput[] = [];
    if (cleanName.length >= 2) {
      orClauses.push({ name: { contains: cleanName, mode: 'insensitive' } });
    }
    for (const token of tokens.slice(0, 4)) {
      if (token.length >= 3) {
        orClauses.push({ name: { contains: token, mode: 'insensitive' } });
      }
    }
    if (query.sku?.trim()) {
      orClauses.push({
        variants: { some: { sku: { equals: query.sku.trim(), mode: 'insensitive' } } },
      });
    }
    if (query.barcode?.trim()) {
      orClauses.push({
        variants: { some: { barcodes: { some: { barcode: query.barcode.trim() } } } },
      });
    }

    if (orClauses.length === 0) return [];

    const candidates = await prisma.product.findMany({
      where: { deletedAt: null, OR: orClauses },
      include: {
        category: { select: { id: true, name: true } },
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        variants: {
          where: { deletedAt: null },
          include: {
            barcodes: { where: { isPrimary: true }, take: 1 },
            inventoryBalances: {
              where: { warehouse: { isDamagedBin: false, isActive: true } },
              select: { availableQty: true },
            },
          },
        },
      },
      take: 15,
    });

    const targetNorm = normalizeText(cleanName);
    const matches: Array<{
      productId: string;
      variantId: string;
      productName: string;
      variantName: string;
      categoryName: string;
      color: string | null;
      size: string | null;
      sku: string;
      barcode: string;
      imageUrl: string | null;
      sellingPrice: number;
      mrp: number;
      purchasePrice?: number;
      availableQty: number;
      exactVariantMatch: boolean;
    }> = [];

    for (const p of candidates) {
      const pNorm = normalizeText(p.name);
      const pTokens = tokenizeName(p.name);
      const overlapCount = tokens.filter((t) => pTokens.includes(t)).length;
      const ratio = tokens.length > 0 ? overlapCount / Math.max(tokens.length, pTokens.length) : 0;
      const nameSimilar =
        pNorm === targetNorm || pNorm.includes(targetNorm) || targetNorm.includes(pNorm) || ratio >= 0.6;

      if (!nameSimilar && !query.sku && !query.barcode) continue;

      for (const v of p.variants) {
        const vColor = normalizeText(v.color);
        const vSize = normalizeText(v.size);
        const sameColor = normColor ? vColor === normColor : !vColor;
        const sameSize = normSize ? vSize === normSize : !vSize;
        const exactName = pNorm === targetNorm;
        const exactVariantMatch = exactName && sameColor && sameSize;
        const availableQty = v.inventoryBalances.reduce((s, b) => s + Number(b.availableQty), 0);

        matches.push({
          productId: p.id,
          variantId: v.id,
          productName: p.name,
          variantName: v.variantName,
          categoryName: p.category.name,
          color: v.color,
          size: v.size,
          sku: v.sku,
          barcode: v.barcodes[0]?.barcode ?? v.sku,
          imageUrl: p.images[0]?.url ?? null,
          sellingPrice: Number(v.sellingPrice),
          mrp: Number(v.mrp),
          ...(includePurchaseCost ? { purchasePrice: Number(v.purchasePrice) } : {}),
          availableQty,
          exactVariantMatch,
        });
      }
    }

    matches.sort((a, b) => Number(b.exactVariantMatch) - Number(a.exactVariantMatch));
    return matches.slice(0, 8);
  },

  async quickAddProduct(
    input: QuickAddProductInput,
    actorUserId: string,
    includePurchaseCost: boolean,
    ip?: string | null
  ) {
    // 1. Prevent accidental duplicate creation from double-taps using idempotencyKey
    if (input.idempotencyKey) {
      const priorAudit = await prisma.auditLog.findFirst({
        where: {
          action: 'QUICK_ADD_PRODUCT',
          entityType: 'Product',
          metadata: { path: ['idempotencyKey'], equals: input.idempotencyKey },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (priorAudit) {
        const existingProduct = await prisma.product.findUnique({
          where: { id: priorAudit.entityId },
          include: {
            category: true,
            gstSlab: true,
            images: { orderBy: { sortOrder: 'asc' } },
            variants: {
              where: { deletedAt: null },
              include: {
                barcodes: true,
                inventoryBalances: {
                  where: { warehouse: { isDamagedBin: false, isActive: true } },
                  select: { availableQty: true },
                },
              },
            },
          },
        });
        if (existingProduct) {
          return {
            duplicateSkipped: true,
            product: sanitizeProductCostFields(existingProduct, includePurchaseCost),
          };
        }
      }
    }

    // 2. Duplicate product / variant warning guard
    if (!input.allowDuplicate) {
      const exactMatches: Array<{ variantId: string; sku: string; productName: string }> = [];
      for (const v of input.variants) {
        const found = await this.findDuplicates(
          { name: input.name, color: v.color, size: v.size ?? v.design },
          includePurchaseCost
        );
        for (const m of found) {
          if (m.exactVariantMatch) exactMatches.push(m);
        }
      }
      if (exactMatches.length > 0) {
        throw new AppError(
          `Possible duplicate product "${exactMatches[0]!.productName}" (${exactMatches[0]!.sku}) already exists. Add stock to the existing item or confirm to create a separate SKU.`,
          409,
          ErrorCodes.CONFLICT,
          { duplicates: exactMatches }
        );
      }
    }

    const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category || category.deletedAt) {
      throw new AppError('Selected category or subcategory not found', 404, ErrorCodes.NOT_FOUND);
    }

    const gstSlab = input.gstSlabId
      ? await prisma.gstTaxSlab.findUnique({ where: { id: input.gstSlabId } })
      : await prisma.gstTaxSlab.findFirst({
          where: { isActive: true },
          orderBy: [{ ratePercent: 'desc' }],
        });
    if (!gstSlab) {
      throw new AppError('No active GST tax slab configured', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const baseSlug = slugify(input.name) || 'gift-item';
    const slugExists = await prisma.product.findUnique({ where: { slug: baseSlug } });
    const finalSlug = slugExists ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          categoryId: category.id,
          gstSlabId: gstSlab.id,
          name: input.name.trim(),
          slug: finalSlug,
          shortDescription: input.shortDescription,
          status: 'ACTIVE',
          isCustomizable: input.isCustomizable,
          isTaxInclusive: true,
          hasVariants: input.variants.length > 1,
          tags: tokenizeName(input.name).slice(0, 6),
        },
      });

      if (input.imageUrl) {
        await tx.productImage.create({
          data: {
            productId: product.id,
            url: input.imageUrl,
            altText: product.name,
            sortOrder: 0,
            isPrimary: true,
          },
        });
      }

      const skus = await allocateNextGsSkus(tx, input.variants.length);

      for (let i = 0; i < input.variants.length; i++) {
        const v = input.variants[i]!;
        const sku = skus[i]!;
        const sizeLabel = v.size?.trim() || v.design?.trim() || undefined;
        const variantName =
          v.variantName?.trim() ||
          [v.color?.trim(), sizeLabel].filter(Boolean).join(' / ') ||
          'Standard';
        const effectiveMrp =
          v.mrp !== undefined && v.mrp >= v.sellingPrice ? v.mrp : v.sellingPrice;

        const variant = await tx.productVariant.create({
          data: {
            productId: product.id,
            sku,
            variantName,
            color: v.color?.trim() || null,
            size: sizeLabel || null,
            attributes: v.attributes ? (v.attributes as Prisma.InputJsonValue) : undefined,
            purchasePrice: new Prisma.Decimal(v.purchasePrice ?? 0),
            mrp: new Prisma.Decimal(effectiveMrp),
            sellingPrice: new Prisma.Decimal(v.sellingPrice),
            lowStockThreshold: new Prisma.Decimal(v.lowStockThreshold ?? 5),
          },
        });

        // Scannable Code 128 barcode synced with permanent GS-XXXXXX SKU
        await tx.barcode.create({
          data: {
            variantId: variant.id,
            barcode: sku,
            format: 'CODE128',
            isPrimary: true,
          },
        });

        if (v.quantity > 0) {
          await postOpeningStockMovement(tx, {
            branchId: input.openingStockBranchId,
            variantId: variant.id,
            sku,
            quantity: v.quantity,
            unitCost: v.purchasePrice ?? 0,
            actorUserId,
            notes: 'Opening stock via Quick Add',
          });
        }
      }

      return tx.product.findUniqueOrThrow({
        where: { id: product.id },
        include: {
          category: { include: { parent: { select: { id: true, name: true, slug: true } } } },
          gstSlab: true,
          images: { orderBy: { sortOrder: 'asc' } },
          variants: {
            where: { deletedAt: null },
            include: {
              barcodes: true,
              inventoryBalances: {
                where: { warehouse: { isDamagedBin: false, isActive: true } },
                select: { availableQty: true },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
    });

    await AuditService.record({
      actorUserId,
      action: 'QUICK_ADD_PRODUCT',
      entityType: 'Product',
      entityId: created.id,
      afterState: {
        name: created.name,
        skus: created.variants.map((v) => v.sku),
      },
      metadata: input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined,
      ipAddress: ip,
    });
    ResponseCache.invalidateCatalogAndInventory();

    return {
      duplicateSkipped: false,
      product: sanitizeProductCostFields(created, includePurchaseCost),
    };
  },
};
