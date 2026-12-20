import { prisma } from '@gso/database';
import type { GiftFinderInput } from '@gso/validations';

export const RECIPIENT_SYNONYMS: Record<string, string[]> = {
  mother: [
    'mother',
    'mom',
    'women',
    'home',
    'decor',
    'crockery',
    'kitchen',
    'plant',
    'vase',
    'frame',
    'photo',
    'painting',
    'hamper',
    'festive',
  ],
  father: [
    'father',
    'dad',
    'men',
    'watch',
    'wallet',
    'pen',
    'desk',
    'perfume',
    'grooming',
    'mug',
    'flask',
    'corporate',
  ],
  wife: [
    'wife',
    'women',
    'couple',
    'anniversary',
    'romantic',
    'watch',
    'perfume',
    'jewellery',
    'teddy',
    'crystal',
    'frame',
    'hamper',
    'keepsake',
  ],
  husband: [
    'husband',
    'men',
    'couple',
    'anniversary',
    'watch',
    'perfume',
    'wallet',
    'grooming',
    'crystal',
    'frame',
    'hamper',
  ],
  girlfriend: [
    'girlfriend',
    'women',
    'teddy',
    'perfume',
    'love',
    'crystal',
    'frame',
    'handbag',
    'cosmetic',
    'jewellery',
    'hamper',
  ],
  boyfriend: [
    'boyfriend',
    'men',
    'watch',
    'perfume',
    'wallet',
    'grooming',
    'mug',
    'keychain',
    'frame',
    'hamper',
  ],
  friend: [
    'friend',
    'birthday',
    'mug',
    'frame',
    'perfume',
    'teddy',
    'keychain',
    'hamper',
    'greeting',
    'painting',
  ],
  child: [
    'child',
    'kid',
    'kids',
    'boy',
    'boys',
    'girl',
    'girls',
    'teddy',
    'toy',
    'toys',
    'drawing',
    'stationery',
    'colour',
    'educational',
    'bottle',
  ],
  couple: [
    'couple',
    'anniversary',
    'wedding',
    'watch',
    'crystal',
    'keepsake',
    'frame',
    'hamper',
    'mug',
  ],
  colleague: [
    'colleague',
    'corporate',
    'bulk',
    'doctor',
    'mr',
    'executive',
    'desk',
    'pen',
    'diary',
    'clock',
    'flask',
    'mug',
    'watch',
    'painting',
    'hamper',
  ],
};

export const OCCASION_SYNONYMS: Record<string, string[]> = {
  birthday: [
    'birthday',
    'celebration',
    'teddy',
    'hamper',
    'watch',
    'perfume',
    'frame',
    'balloon',
    'surprise',
  ],
  anniversary: [
    'anniversary',
    'couple',
    'crystal',
    'keepsake',
    'watch',
    'perfume',
    'teddy',
    'frame',
    'romantic',
    'hamper',
  ],
  wedding: [
    'wedding',
    'culture',
    'tradition',
    'aher',
    'kelvan',
    'rukhvat',
    'couple',
    'potli',
    'crockery',
    'dinner',
    'decorative',
    'hamper',
  ],
  festival: [
    'festival',
    'diwali',
    'ganeshotsav',
    'gudi',
    'raksha',
    'dry',
    'decorative',
    'home',
    'hamper',
    'festive',
  ],
  corporate: [
    'corporate',
    'bulk',
    'executive',
    'pen',
    'diary',
    'desk',
    'mug',
    'watch',
    'painting',
    'appreciation',
    'hamper',
  ],
  thank: [
    'thank',
    'appreciation',
    'doctor',
    'corporate',
    'painting',
    'frame',
    'perfume',
    'hamper',
    'decorative',
  ],
  baby: ['baby', 'dohale', 'barse', 'teddy', 'frame', 'balloon', 'kids'],
  housewarming: [
    'housewarming',
    'griha',
    'pravesh',
    'vastu',
    'home',
    'decor',
    'plant',
    'vase',
    'clock',
    'painting',
    'fountain',
    'crockery',
  ],
};

const STYLE_SYNONYMS: Record<string, string[]> = {
  romantic: ['couple', 'love', 'crystal', 'keepsake', 'teddy', 'perfume', 'watch', 'frame', 'anniversary'],
  luxury: ['luxury', 'royal', 'signature', 'oud', 'crystal', 'watch', 'hamper', 'perfume'],
  personalised: ['personalised', 'engraved', 'custom', 'photo', 'frame', 'printed', 'lamp', 'mug', 'keychain'],
  handmade: ['handmade', 'painting', 'resin', 'card', 'craft', 'decorative', 'keepsake'],
  homedecor: ['home', 'decor', 'decorative', 'painting', 'vase', 'clock', 'plant', 'lamp', 'fountain'],
  cute: ['teddy', 'bear', 'toy', 'mug', 'keychain', 'frame', 'pillow'],
};

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function expandKeywords(phrase: string, dictionary: Record<string, string[]>): string[] {
  const tokens = tokenize(phrase);
  const expanded = new Set<string>(tokens);
  for (const t of tokens) {
    for (const [key, list] of Object.entries(dictionary)) {
      if (t === key || t.includes(key) || key.includes(t)) {
        list.forEach((word) => expanded.add(word));
      }
    }
  }
  return Array.from(expanded);
}

export interface GiftFinderRecommendation {
  rank: number;
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  variantName: string;
  sku: string;
  categoryName: string;
  imageUrl: string | null;
  price: number;
  mrp: number;
  discountPercent: number;
  availableQty: number;
  isCustomizable: boolean;
  withinBudget: boolean;
  matchPercent: number;
  matchReasons: string[];
}

export async function fetchInStockCatalogProducts() {
  const defaultBranch = await prisma.branch.findFirst({
    where: { isDefault: true, isActive: true, deletedAt: null },
    select: { id: true },
  });

  return prisma.product.findMany({
    where: {
      deletedAt: null,
      status: 'ACTIVE',
      variants: {
        some: {
          deletedAt: null,
          isActive: true,
          inventoryBalances: {
            some: {
              ...(defaultBranch ? { branchId: defaultBranch.id } : {}),
              warehouse: { isDamagedBin: false, isActive: true },
              availableQty: { gt: 0 },
            },
          },
        },
      },
    },
    include: {
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
          parent: { select: { id: true, name: true, slug: true } },
        },
      },
      brand: { select: { name: true } },
      images: {
        orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
        take: 1,
        select: { url: true },
      },
      variants: {
        where: { deletedAt: null, isActive: true },
        include: {
          inventoryBalances: {
            where: {
              ...(defaultBranch ? { branchId: defaultBranch.id } : {}),
              warehouse: { isDamagedBin: false, isActive: true },
            },
            select: { availableQty: true },
          },
        },
      },
    },
  });
}

export const GiftFinderService = {
  async recommend(input: GiftFinderInput) {
    const products = await fetchInStockCatalogProducts();

    const recipientTokens = expandKeywords(input.recipient, RECIPIENT_SYNONYMS);
    const occasionTokens = expandKeywords(input.occasion, OCCASION_SYNONYMS);
    const prefTokens = tokenize(input.preferences ?? '');
    const styleTokens = input.styleTags.flatMap((tag) => expandKeywords(tag, STYLE_SYNONYMS));
    const wantsPersonalised = [...prefTokens, ...styleTokens].some((t) =>
      ['personalised', 'personalized', 'custom', 'engraved', 'photo', 'name'].includes(t),
    );

    const minB = input.minBudget;
    const maxB = input.maxBudget;
    const midpoint =
      minB !== undefined && maxB !== undefined
        ? (minB + maxB) / 2
        : maxB !== undefined
          ? maxB * 0.75
          : minB !== undefined
            ? minB * 1.25
            : undefined;

    type ScoredCandidate = Omit<GiftFinderRecommendation, 'rank'> & { rawScore: number };
    const scored: ScoredCandidate[] = [];

    for (const product of products) {
      const inStockVariants = product.variants
        .map((v) => ({
          variant: v,
          availableQty: v.inventoryBalances.reduce((s, b) => s + Number(b.availableQty), 0),
          price: Number(v.discountPrice ?? v.sellingPrice),
          mrp: Number(v.mrp),
        }))
        .filter((entry) => entry.availableQty > 0);

      if (inStockVariants.length === 0) continue;

      // Pick best stocked variant: prefer variants inside budget, otherwise closest to budget
      inStockVariants.sort((a, b) => {
        const aIn =
          (minB === undefined || a.price >= minB) && (maxB === undefined || a.price <= maxB);
        const bIn =
          (minB === undefined || b.price >= minB) && (maxB === undefined || b.price <= maxB);
        if (aIn !== bIn) return aIn ? -1 : 1;
        if (midpoint !== undefined) {
          return Math.abs(a.price - midpoint) - Math.abs(b.price - midpoint);
        }
        return a.price - b.price;
      });

      const chosen = inStockVariants[0]!;
      const withinBudget =
        (minB === undefined || chosen.price >= minB) &&
        (maxB === undefined || chosen.price <= maxB);

      const searchableText = [
        product.name,
        product.shortDescription ?? '',
        product.description ?? '',
        product.category.name,
        product.category.parent?.name ?? '',
        product.brand?.name ?? '',
        product.tags.join(' '),
        chosen.variant.variantName,
        chosen.variant.color ?? '',
      ]
        .join(' ')
        .toLowerCase();

      const reasons: string[] = [];
      let score = 15; // Base score for being active and verified in stock

      // 1. Budget fit (highest weight)
      if (minB !== undefined || maxB !== undefined) {
        if (withinBudget) {
          score += 50;
          if (midpoint !== undefined && midpoint > 0) {
            const closeness = Math.max(0, 1 - Math.abs(chosen.price - midpoint) / midpoint);
            score += Math.round(closeness * 10);
          }
          reasons.push('Matches your budget');
        } else {
          const distance =
            minB !== undefined && chosen.price < minB
              ? minB - chosen.price
              : maxB !== undefined && chosen.price > maxB
                ? chosen.price - maxB
                : 0;
          const ref = Math.max(100, midpoint ?? maxB ?? minB ?? 500);
          score -= Math.min(35, Math.round((distance / ref) * 30));
          reasons.push('Closest stocked match to budget');
        }
      } else {
        reasons.push('Ready in stock');
      }

      // 2. Recipient semantic match
      const matchedRecipientWords = recipientTokens.filter((kw) => searchableText.includes(kw));
      if (matchedRecipientWords.length > 0) {
        score += Math.min(24, matchedRecipientWords.length * 8);
        reasons.push(`Great for ${input.recipient}`);
      }

      // 3. Occasion semantic match
      const matchedOccasionWords = occasionTokens.filter((kw) => searchableText.includes(kw));
      if (matchedOccasionWords.length > 0) {
        score += Math.min(24, matchedOccasionWords.length * 8);
        reasons.push(`Suited for ${input.occasion}`);
      }

      // 4. Preferences & style tags match (explicit user preferences get highest relevance weight)
      const matchedExplicitPrefs = prefTokens.filter((kw) => searchableText.includes(kw));
      if (matchedExplicitPrefs.length > 0) {
        score += Math.min(36, matchedExplicitPrefs.length * 14);
        reasons.push(`Matches "${matchedExplicitPrefs.slice(0, 2).join(', ')}"`);
      }

      const matchedStyleWords = Array.from(new Set(styleTokens)).filter((kw) =>
        searchableText.includes(kw),
      );
      if (matchedStyleWords.length > 0) {
        score += Math.min(18, matchedStyleWords.length * 6);
        if (matchedExplicitPrefs.length === 0) {
          reasons.push(`Fits ${input.styleTags.slice(0, 2).join(' & ')} style`);
        }
      }

      if (product.isCustomizable) {
        score += wantsPersonalised ? 16 : 6;
        if (wantsPersonalised || reasons.length < 3) {
          reasons.push('Customisable gift');
        }
      }

      const discountPercent =
        chosen.mrp > chosen.price
          ? Math.round(((chosen.mrp - chosen.price) / chosen.mrp) * 100)
          : 0;
      if (discountPercent > 0) {
        score += Math.min(8, Math.round(discountPercent / 5));
        if (reasons.length < 3) {
          reasons.push(`${discountPercent}% festive discount`);
        }
      }

      const matchPercent = Math.max(58, Math.min(99, Math.round(52 + score * 0.42)));

      scored.push({
        rawScore: score,
        productId: product.id,
        variantId: chosen.variant.id,
        slug: product.slug,
        name: product.name,
        variantName: chosen.variant.variantName,
        sku: chosen.variant.sku,
        categoryName: product.category.name,
        imageUrl: product.images[0]?.url ?? null,
        price: chosen.price,
        mrp: chosen.mrp,
        discountPercent,
        availableQty: chosen.availableQty,
        isCustomizable: product.isCustomizable,
        withinBudget,
        matchPercent,
        matchReasons: reasons.slice(0, 3),
      });
    }

    // Sort: withinBudget items first when budget specified, then highest semantic score, then lowest price difference
    scored.sort((a, b) => {
      if (a.withinBudget !== b.withinBudget) return a.withinBudget ? -1 : 1;
      if (b.rawScore !== a.rawScore) return b.rawScore - a.rawScore;
      return b.availableQty - a.availableQty;
    });

    const topFive: GiftFinderRecommendation[] = scored.slice(0, 5).map(({ rawScore: _s, ...item }, idx) => ({
      rank: idx + 1,
      ...item,
    }));

    const exactBudgetCount = topFive.filter((item) => item.withinBudget).length;
    const budgetText =
      minB !== undefined && maxB !== undefined
        ? `₹${minB}–₹${maxB}`
        : maxB !== undefined
          ? `up to ₹${maxB}`
          : minB !== undefined
            ? `₹${minB}+`
            : 'any budget';

    const summary =
      topFive.length === 0
        ? 'No active products are currently in stock.'
        : exactBudgetCount === topFive.length
          ? `Top ${topFive.length} in-stock gifts picked for ${input.recipient} (${input.occasion}) within ${budgetText}.`
          : exactBudgetCount > 0
            ? `Found ${exactBudgetCount} exact match${exactBudgetCount > 1 ? 'es' : ''} in ${budgetText} plus ${topFive.length - exactBudgetCount} closest in-stock gift(s).`
            : `No in-stock gifts found strictly inside ${budgetText}; showing the ${topFive.length} closest in-stock alternatives.`;

    return {
      summary,
      totalInStockChecked: scored.length,
      exactBudgetCount,
      recommendations: topFive,
    };
  },
};
