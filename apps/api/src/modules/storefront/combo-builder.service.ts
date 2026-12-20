import type { ComboBuilderInput } from '@gso/validations';
import {
  expandKeywords,
  fetchInStockCatalogProducts,
  OCCASION_SYNONYMS,
  RECIPIENT_SYNONYMS,
} from './gift-finder.service.js';

export interface ComboProductItem {
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  variantName: string;
  sku: string;
  categoryId: string;
  categoryName: string;
  imageUrl: string | null;
  price: number;
  mrp: number;
  discountPercent: number;
  availableQty: number;
  isCustomizable: boolean;
  relevanceScore: number;
  fitReason: string;
}

interface ScoredComboCandidate extends ComboProductItem {
  sortScore: number;
}

/**
 * Generates up to 25 distinct product combinations from the pool whose total never exceeds `budget`.
 * Works deterministically without external APIs using beam/DFS over the top-ranked candidates.
 */
function generateValidCombos(
  pool: ScoredComboCandidate[],
  budget: number,
): Array<{ items: ScoredComboCandidate[]; totalPrice: number; comboScore: number }> {
  const candidates = pool.slice(0, 18);
  const results: Array<{
    key: string;
    items: ScoredComboCandidate[];
    totalPrice: number;
    comboScore: number;
  }> = [];
  const seenKeys = new Set<string>();

  const maxItems = Math.min(5, candidates.length);

  function evaluateAndRecord(chosen: ScoredComboCandidate[], totalPrice: number) {
    if (chosen.length === 0 || totalPrice > budget) return;
    const key = chosen
      .map((c) => c.productId)
      .sort()
      .join('|');
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    const distinctCats = new Set(chosen.map((c) => c.categoryId)).size;
    const utilization = budget > 0 ? totalPrice / budget : 0;
    const avgRelevance =
      chosen.reduce((sum, c) => sum + c.relevanceScore, 0) / chosen.length;

    // Reward multi-item gift hampers (2-4 items), diverse categories, high relevance, and healthy budget usage
    const multiItemBonus = chosen.length >= 2 ? 25 + Math.min(3, chosen.length) * 6 : 0;
    const diversityBonus = distinctCats * 12;
    const budgetUtilizationBonus = utilization * 38;
    const comboScore = avgRelevance + multiItemBonus + diversityBonus + budgetUtilizationBonus;

    results.push({
      key,
      items: [...chosen],
      totalPrice: Number(totalPrice.toFixed(2)),
      comboScore,
    });
  }

  function dfs(startIdx: number, chosen: ScoredComboCandidate[], currentSum: number) {
    if (chosen.length > 0) {
      evaluateAndRecord(chosen, currentSum);
    }
    if (chosen.length >= maxItems || results.length >= 60) return;

    for (let i = startIdx; i < candidates.length; i++) {
      const next = candidates[i]!;
      const nextSum = Number((currentSum + next.price).toFixed(2));
      if (nextSum > budget) continue;
      chosen.push(next);
      dfs(i + 1, chosen, nextSum);
      chosen.pop();
    }
  }

  dfs(0, [], 0);

  // Prefer multi-item combos when available, then highest overall comboScore
  results.sort((a, b) => {
    const aMulti = a.items.length >= 2 ? 1 : 0;
    const bMulti = b.items.length >= 2 ? 1 : 0;
    if (aMulti !== bMulti) return bMulti - aMulti;
    return b.comboScore - a.comboScore;
  });

  // Return top diverse combinations for Surprise Me cycling
  return results.slice(0, 12).map(({ items, totalPrice, comboScore }) => ({
    items,
    totalPrice,
    comboScore,
  }));
}

export const ComboBuilderService = {
  async buildCombo(input: ComboBuilderInput) {
    const products = await fetchInStockCatalogProducts();
    const recipientTokens = expandKeywords(input.recipient, RECIPIENT_SYNONYMS);
    const occasionTokens = expandKeywords(input.occasion, OCCASION_SYNONYMS);

    const allStocked: ScoredComboCandidate[] = [];

    for (const product of products) {
      const validVariants = product.variants
        .map((v) => ({
          variant: v,
          availableQty: v.inventoryBalances.reduce((s, b) => s + Number(b.availableQty), 0),
          price: Number(v.discountPrice ?? v.sellingPrice),
          mrp: Number(v.mrp),
        }))
        .filter((entry) => entry.availableQty > 0);

      if (validVariants.length === 0) continue;

      // Pick best affordable stocked variant <= budget if available, else cheapest stocked
      validVariants.sort((a, b) => {
        const aFits = a.price <= input.budget;
        const bFits = b.price <= input.budget;
        if (aFits !== bFits) return aFits ? -1 : 1;
        return a.price - b.price;
      });

      const chosen = validVariants[0]!;
      const searchable = [
        product.name,
        product.shortDescription ?? '',
        product.description ?? '',
        product.category.name,
        product.category.parent?.name ?? '',
        product.brand?.name ?? '',
        product.tags.join(' '),
        chosen.variant.variantName,
      ]
        .join(' ')
        .toLowerCase();

      const matchedRec = recipientTokens.filter((t) => searchable.includes(t));
      const matchedOcc = occasionTokens.filter((t) => searchable.includes(t));

      let relevance = 20;
      const reasonParts: string[] = [];
      if (matchedRec.length > 0) {
        relevance += Math.min(30, matchedRec.length * 10);
        reasonParts.push(`For ${input.recipient}`);
      }
      if (matchedOcc.length > 0) {
        relevance += Math.min(30, matchedOcc.length * 10);
        reasonParts.push(input.occasion);
      }
      if (product.isCustomizable) {
        relevance += 8;
        reasonParts.push('Customisable');
      }

      const discountPercent =
        chosen.mrp > chosen.price
          ? Math.round(((chosen.mrp - chosen.price) / chosen.mrp) * 100)
          : 0;

      allStocked.push({
        productId: product.id,
        variantId: chosen.variant.id,
        slug: product.slug,
        name: product.name,
        variantName: chosen.variant.variantName,
        sku: chosen.variant.sku,
        categoryId: product.category.id,
        categoryName: product.category.name,
        imageUrl: product.images[0]?.url ?? null,
        price: chosen.price,
        mrp: chosen.mrp,
        discountPercent,
        availableQty: chosen.availableQty,
        isCustomizable: product.isCustomizable,
        relevanceScore: relevance,
        fitReason:
          reasonParts.length > 0 ? reasonParts.join(' · ') : `${product.category.name} Pick`,
        sortScore: relevance + (discountPercent > 0 ? 5 : 0),
      });
    }

    const lowestAvailablePrice =
      allStocked.length > 0 ? Math.min(...allStocked.map((item) => item.price)) : null;

    const affordablePool = allStocked
      .filter((item) => item.price <= input.budget)
      .sort((a, b) => b.sortScore - a.sortScore || a.price - b.price);

    if (affordablePool.length === 0) {
      return {
        budget: input.budget,
        totalPrice: 0,
        remainingBudget: input.budget,
        variationCount: 0,
        lowestAvailablePrice,
        summary:
          lowestAvailablePrice !== null
            ? `No stocked gift starts below ₹${input.budget}. Lowest in-stock gift is ₹${lowestAvailablePrice}.`
            : 'No products are currently in stock.',
        comboItems: [] as ComboProductItem[],
        catalogAddOns: [] as ComboProductItem[],
      };
    }

    const combos = generateValidCombos(affordablePool, input.budget);
    const chosenCombo = combos[input.variationSeed % combos.length]!;
    const totalPrice = chosenCombo.totalPrice;
    const remainingBudget = Number(Math.max(0, input.budget - totalPrice).toFixed(2));

    const stripSortScore = ({ sortScore: _s, ...item }: ScoredComboCandidate): ComboProductItem =>
      item;

    return {
      budget: input.budget,
      totalPrice,
      remainingBudget,
      variationCount: combos.length,
      lowestAvailablePrice,
      summary: `Curated ${chosenCombo.items.length}-gift ${input.occasion} hamper for ${input.recipient} totalling ₹${totalPrice} (₹${remainingBudget} under your ₹${input.budget} budget).`,
      comboItems: chosenCombo.items.map(stripSortScore),
      catalogAddOns: affordablePool.slice(0, 24).map(stripSortScore),
    };
  },
};
