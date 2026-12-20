import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';

export interface AiGiftRecommendation {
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

interface GiftFinderResponse {
  summary: string;
  totalInStockChecked: number;
  exactBudgetCount: number;
  recommendations: AiGiftRecommendation[];
}

interface AiGiftFinderSectionProps {
  onOpenProduct: (slug: string) => void;
  onOpenCart: () => void;
  embedded?: boolean;
}

const RECIPIENTS = [
  'Mother',
  'Father',
  'Wife',
  'Husband',
  'Friend',
  'Child',
  'Girlfriend',
  'Boyfriend',
  'Couple',
  'Colleague / Doctor',
] as const;

const OCCASIONS = [
  'Birthday',
  'Anniversary',
  'Wedding',
  'Festival',
  'Thank You',
  'Baby Shower',
  'Housewarming',
  'Corporate',
] as const;

const BUDGET_PRESETS = [
  { id: 'any', label: 'Any Budget', min: '', max: '' },
  { id: 'u500', label: '₹200 – ₹500', min: '200', max: '500' },
  { id: '500to1000', label: '₹500 – ₹1,000', min: '500', max: '1000' },
  { id: '1kto2500', label: '₹1,000 – ₹2,500', min: '1000', max: '2500' },
  { id: '2500plus', label: '₹2,500+', min: '2500', max: '' },
] as const;

const STYLE_TAGS = [
  'Romantic',
  'Luxury',
  'Personalised',
  'Handmade',
  'Home Decor',
  'Cute',
] as const;

function AnimatedRecommendationCard({
  item,
  index,
  added,
  onAddToCart,
  onOpenCart,
  onOpenProduct,
}: {
  item: AiGiftRecommendation;
  index: number;
  added: boolean;
  onAddToCart: () => void;
  onOpenCart: () => void;
  onOpenProduct: () => void;
}) {
  const fade = useRef(new Animated.Value(0)).current;
  const slideY = useRef(new Animated.Value(14)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 320,
        delay: index * 75,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(slideY, {
        toValue: 0,
        friction: 8,
        tension: 65,
        delay: index * 75,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [fade, slideY, index]);

  const imageUri = resolveMediaUrl(item.imageUrl);

  return (
    <Animated.View
      style={[
        styles.recCard,
        { opacity: fade, transform: [{ translateY: slideY }] },
      ]}
    >
      <View style={styles.recTopMeta}>
        <View style={styles.rankBadge}>
          <Text style={styles.rankBadgeText}>
            #{item.rank} AI Pick · {item.matchPercent}% Fit
          </Text>
        </View>
        <View
          style={[
            styles.budgetTag,
            item.withinBudget ? styles.budgetTagExact : styles.budgetTagAlt,
          ]}
        >
          <Text
            style={[
              styles.budgetTagText,
              item.withinBudget ? styles.budgetTagTextExact : styles.budgetTagTextAlt,
            ]}
          >
            {item.withinBudget ? '✓ In Budget' : 'Closest In-Stock'}
          </Text>
        </View>
      </View>

      <TouchableOpacity activeOpacity={0.88} onPress={onOpenProduct} style={styles.recBodyRow}>
        <View style={styles.recThumbBox}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.recThumb} resizeMode="cover" />
          ) : (
            <Ionicons name="gift-outline" size={24} color={COLORS.navy700} />
          )}
          {item.discountPercent > 0 ? (
            <View style={styles.discBadge}>
              <Text style={styles.discBadgeText}>{item.discountPercent}% OFF</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.recInfo}>
          <Text style={styles.recCategory} numberOfLines={1}>
            {item.categoryName}
          </Text>
          <Text style={styles.recName} numberOfLines={2}>
            {item.name}
          </Text>
          <View style={styles.priceRow}>
            <Text style={styles.recPrice}>₹{item.price}</Text>
            {item.mrp > item.price ? (
              <Text style={styles.recMrp}>₹{item.mrp}</Text>
            ) : null}
            <View style={styles.stockPill}>
              <Text style={styles.stockPillText}>✓ {item.availableQty} In Stock</Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {item.matchReasons.length > 0 ? (
        <View style={styles.reasonsRow}>
          {item.matchReasons.map((reason) => (
            <View key={reason} style={styles.reasonChip}>
              <Text style={styles.reasonChipText}>{reason}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.recActions}>
        <TouchableOpacity
          onPress={onAddToCart}
          style={[styles.addCartBtn, added && styles.addCartBtnAdded]}
        >
          <Ionicons
            name={added ? 'checkmark-circle' : 'bag-add-outline'}
            size={15}
            color={added ? COLORS.white : COLORS.navy950}
          />
          <Text style={[styles.addCartText, added && { color: COLORS.white }]}>
            {added ? 'Added to Cart ✓' : 'Add to Cart'}
          </Text>
        </TouchableOpacity>

        {added ? (
          <TouchableOpacity onPress={onOpenCart} style={styles.viewBagBtn}>
            <Text style={styles.viewBagText}>View Bag →</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={onOpenProduct} style={styles.detailsBtn}>
            <Text style={styles.detailsText}>Details →</Text>
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );
}

export function AiGiftFinderSection({
  onOpenProduct,
  onOpenCart,
  embedded = false,
}: AiGiftFinderSectionProps) {
  const addItem = useMobileCartStore((s) => s.addItem);

  const [expanded, setExpanded] = useState(embedded);
  const [recipient, setRecipient] = useState<string>('Wife');
  const [occasion, setOccasion] = useState<string>('Birthday');
  const [minBudget, setMinBudget] = useState<string>('500');
  const [maxBudget, setMaxBudget] = useState<string>('2500');
  const [selectedStyles, setSelectedStyles] = useState<string[]>([]);
  const [preferences, setPreferences] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<GiftFinderResponse | null>(null);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  const sparklePulse = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparklePulse, {
          toValue: 1.08,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(sparklePulse, {
          toValue: 0.9,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sparklePulse]);

  function toggleStyle(tag: string) {
    setSelectedStyles((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  }

  function applyBudgetPreset(min: string, max: string) {
    setMinBudget(min);
    setMaxBudget(max);
  }

  async function handleFindGifts() {
    setErrorMsg(null);
    const minVal = minBudget.trim() ? Number(minBudget.trim()) : undefined;
    const maxVal = maxBudget.trim() ? Number(maxBudget.trim()) : undefined;

    if (minVal !== undefined && (Number.isNaN(minVal) || minVal < 0)) {
      setErrorMsg('Enter a valid minimum budget amount.');
      return;
    }
    if (maxVal !== undefined && (Number.isNaN(maxVal) || maxVal < 0)) {
      setErrorMsg('Enter a valid maximum budget amount.');
      return;
    }
    if (minVal !== undefined && maxVal !== undefined && maxVal < minVal) {
      setErrorMsg('Maximum budget must be greater than or equal to minimum budget.');
      return;
    }

    setLoading(true);
    setAddedIds({});
    try {
      const res = await mobileApiFetch<GiftFinderResponse>('/storefront/gift-finder', {
        method: 'POST',
        body: JSON.stringify({
          recipient: recipient.trim(),
          occasion: occasion.trim(),
          ...(minVal !== undefined ? { minBudget: minVal } : {}),
          ...(maxVal !== undefined ? { maxBudget: maxVal } : {}),
          ...(preferences.trim() ? { preferences: preferences.trim() } : {}),
          styleTags: selectedStyles,
        }),
      });
      if (!res.success || !res.data) {
        setErrorMsg(formatApiError(res.error, 'Could not find recommendations right now.'));
        return;
      }
      setResult(res.data);
    } catch {
      setErrorMsg('Unable to reach recommendation service. Please retry.');
    } finally {
      setLoading(false);
    }
  }

  function handleAddRecommendedToCart(item: AiGiftRecommendation) {
    addItem({
      variantId: item.variantId,
      productName: item.name,
      variantName: item.variantName,
      sku: item.sku,
      unitPrice: item.price,
      quantity: 1,
      giftWrapRequired: false,
      imageUrl: resolveMediaUrl(item.imageUrl) ?? undefined,
    });
    setAddedIds((prev) => ({ ...prev, [item.variantId]: true }));
  }

  return (
    <View style={embedded ? undefined : styles.container}>
      {!embedded ? (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => setExpanded((p) => !p)}
          style={styles.headerBanner}
        >
          <Animated.View style={[styles.sparkleBox, { transform: [{ scale: sparklePulse }] }]}>
            <Ionicons name="sparkles" size={18} color={COLORS.navy950} />
          </Animated.View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.eyebrow}>SMART GIFT CONCIERGE · LIVE IN-STOCK MATCHING</Text>
            <Text style={styles.title}>Find the Perfect Gift with AI ✨</Text>
            {!expanded ? (
              <Text style={styles.collapsedSub} numberOfLines={1}>
                Pick recipient, occasion &amp; budget for top 5 picks
              </Text>
            ) : null}
          </View>
          <View style={[styles.togglePill, expanded ? styles.togglePillClose : styles.togglePillOpen]}>
            <Text
              style={[
                styles.togglePillText,
                expanded ? styles.togglePillTextClose : styles.togglePillTextOpen,
              ]}
            >
              {expanded ? 'Close ✕' : 'Find Gift ▾'}
            </Text>
          </View>
        </TouchableOpacity>
      ) : null}

      {embedded || expanded ? (
        <View style={[styles.body, embedded && { padding: 0 }]}>
          {/* 1. Recipient */}
          <View style={styles.block}>
            <Text style={styles.label}>1. Who is the gift for?</Text>
            <View style={styles.chipsWrap}>
              {RECIPIENTS.map((r) => {
                const active = recipient === r;
                return (
                  <TouchableOpacity
                    key={r}
                    onPress={() => setRecipient(r)}
                    style={[styles.pill, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, active && styles.pillTextActive]}>{r}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* 2. Occasion */}
          <View style={styles.block}>
            <Text style={styles.label}>2. What is the occasion?</Text>
            <View style={styles.chipsWrap}>
              {OCCASIONS.map((o) => {
                const active = occasion === o;
                return (
                  <TouchableOpacity
                    key={o}
                    onPress={() => setOccasion(o)}
                    style={[styles.pill, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, active && styles.pillTextActive]}>{o}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* 3. Budget Min & Max */}
          <View style={styles.block}>
            <Text style={styles.label}>3. Budget Range (Min ₹ – Max ₹)</Text>
            <View style={styles.chipsWrap}>
              {BUDGET_PRESETS.map((bp) => {
                const active = minBudget === bp.min && maxBudget === bp.max;
                return (
                  <TouchableOpacity
                    key={bp.id}
                    onPress={() => applyBudgetPreset(bp.min, bp.max)}
                    style={[styles.budgetPill, active && styles.budgetPillActive]}
                  >
                    <Text style={[styles.budgetPillText, active && styles.budgetPillTextActive]}>
                      {bp.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.budgetInputsRow}>
              <View style={styles.budgetInputBox}>
                <Text style={styles.budgetPrefix}>Min ₹</Text>
                <TextInput
                  value={minBudget}
                  onChangeText={setMinBudget}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor={COLORS.slate400}
                  style={[
                    styles.budgetInput,
                    Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
                  ]}
                />
              </View>
              <View style={styles.budgetInputBox}>
                <Text style={styles.budgetPrefix}>Max ₹</Text>
                <TextInput
                  value={maxBudget}
                  onChangeText={setMaxBudget}
                  keyboardType="number-pad"
                  placeholder="Any"
                  placeholderTextColor={COLORS.slate400}
                  style={[
                    styles.budgetInput,
                    Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
                  ]}
                />
              </View>
            </View>
          </View>

          {/* 4. Optional Gift Preferences */}
          <View style={styles.block}>
            <Text style={styles.label}>4. Gift Preferences (Optional)</Text>
            <View style={styles.chipsWrap}>
              {STYLE_TAGS.map((tag) => {
                const active = selectedStyles.includes(tag);
                return (
                  <TouchableOpacity
                    key={tag}
                    onPress={() => toggleStyle(tag)}
                    style={[styles.stylePill, active && styles.stylePillActive]}
                  >
                    <Text style={[styles.stylePillText, active && styles.stylePillTextActive]}>
                      {active ? `✓ ${tag}` : tag}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              value={preferences}
              onChangeText={setPreferences}
              placeholder="e.g. perfume, rose gold watch, photo frame, teddy..."
              placeholderTextColor={COLORS.slate400}
              style={[
                styles.prefInput,
                Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
              ]}
            />
          </View>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            onPress={() => void handleFindGifts()}
            disabled={loading}
            activeOpacity={0.9}
            style={[styles.findBtn, loading && { opacity: 0.72 }]}
          >
            {loading ? (
              <View style={styles.findBtnInner}>
                <ActivityIndicator size="small" color={COLORS.navy950} />
                <Text style={styles.findBtnText}>Finding Best In-Stock Gifts...</Text>
              </View>
            ) : (
              <Text style={styles.findBtnText}>✨ Find Best 5 Gifts →</Text>
            )}
          </TouchableOpacity>

          {/* AI Recommendations List */}
          {result ? (
            <View style={styles.resultsSection}>
              <View style={styles.resultsHeader}>
                <Text style={styles.resultsTitle}>Top {result.recommendations.length} AI Recommendations</Text>
                <Text style={styles.resultsSummary}>{result.summary}</Text>
              </View>

              {result.recommendations.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>
                    No active products are currently in stock matching this query. Try widening your
                    budget or clearing preference filters.
                  </Text>
                </View>
              ) : (
                result.recommendations.map((item, idx) => (
                  <AnimatedRecommendationCard
                    key={item.variantId}
                    item={item}
                    index={idx}
                    added={Boolean(addedIds[item.variantId])}
                    onAddToCart={() => handleAddRecommendedToCart(item)}
                    onOpenCart={onOpenCart}
                    onOpenProduct={() => onOpenProduct(item.slug)}
                  />
                ))
              )}
            </View>
          ) : null}

          {!embedded ? (
            <TouchableOpacity
              onPress={() => setExpanded(false)}
              style={styles.bottomCollapseBtn}
            >
              <Ionicons name="chevron-up" size={15} color={COLORS.navy900} />
              <Text style={styles.bottomCollapseText}>Minimize AI Gift Finder</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 14,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.gold500,
    shadowColor: COLORS.navy950,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  headerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  sparkleBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    color: COLORS.gold400,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '900',
    marginTop: 1,
  },
  collapsedSub: {
    color: COLORS.navy100,
    fontSize: 11,
    marginTop: 2,
  },
  togglePill: {
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
    flexShrink: 0,
  },
  togglePillOpen: {
    backgroundColor: COLORS.gold500,
  },
  togglePillClose: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  togglePillText: {
    fontSize: 11,
    fontWeight: '900',
  },
  togglePillTextOpen: {
    color: COLORS.navy950,
  },
  togglePillTextClose: {
    color: COLORS.white,
  },
  bottomCollapseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.slate100,
    borderRadius: 10,
    paddingVertical: 9,
    marginTop: 2,
  },
  bottomCollapseText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.navy900,
  },
  body: {
    padding: 14,
    gap: 13,
  },
  block: {
    gap: 7,
  },
  label: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.navy900,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pill: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.cream,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  pillActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.navy900,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.navy900,
  },
  pillTextActive: {
    color: COLORS.gold400,
  },
  budgetPill: {
    borderWidth: 1,
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.white,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  budgetPillActive: {
    backgroundColor: COLORS.gold500,
  },
  budgetPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.navy900,
  },
  budgetPillTextActive: {
    color: COLORS.navy950,
    fontWeight: '900',
  },
  budgetInputsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  budgetInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 10,
    backgroundColor: COLORS.cream,
  },
  budgetPrefix: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.slate500,
  },
  budgetInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy900,
  },
  stylePill: {
    borderWidth: 1,
    borderColor: COLORS.navy100,
    backgroundColor: COLORS.navy50,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stylePillActive: {
    backgroundColor: COLORS.gold100,
    borderColor: COLORS.gold600,
  },
  stylePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.navy800,
  },
  stylePillTextActive: {
    color: COLORS.navy950,
    fontWeight: '800',
  },
  prefInput: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12,
    color: COLORS.navy900,
    backgroundColor: COLORS.cream,
  },
  errorBox: {
    backgroundColor: COLORS.rose50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.rose700,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.rose700,
  },
  findBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  findBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  findBtnText: {
    color: COLORS.navy950,
    fontSize: 14,
    fontWeight: '900',
  },
  resultsSection: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
    gap: 10,
  },
  resultsHeader: {
    gap: 2,
  },
  resultsTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.navy900,
  },
  resultsSummary: {
    fontSize: 11,
    color: COLORS.slate500,
    lineHeight: 16,
  },
  emptyBox: {
    backgroundColor: COLORS.slate100,
    borderRadius: 10,
    padding: 12,
  },
  emptyText: {
    fontSize: 12,
    color: COLORS.slate700,
    textAlign: 'center',
  },
  recCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    backgroundColor: COLORS.cream,
    padding: 11,
    gap: 9,
  },
  recTopMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  rankBadge: {
    backgroundColor: COLORS.navy900,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  rankBadgeText: {
    color: COLORS.gold400,
    fontSize: 10,
    fontWeight: '800',
  },
  budgetTag: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  budgetTagExact: { backgroundColor: COLORS.emerald50 },
  budgetTagAlt: { backgroundColor: COLORS.gold100 },
  budgetTagText: { fontSize: 10, fontWeight: '800' },
  budgetTagTextExact: { color: COLORS.emerald700 },
  budgetTagTextAlt: { color: COLORS.gold700 },
  recBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  recThumbBox: {
    width: 68,
    height: 68,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  recThumb: {
    width: '100%',
    height: '100%',
  },
  discBadge: {
    position: 'absolute',
    left: 4,
    top: 4,
    backgroundColor: COLORS.gold500,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  discBadgeText: {
    fontSize: 8,
    fontWeight: '900',
    color: COLORS.navy950,
  },
  recInfo: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  recCategory: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.slate500,
  },
  recName: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.navy900,
    lineHeight: 17,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  recPrice: {
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.navy900,
  },
  recMrp: {
    fontSize: 11,
    color: COLORS.slate400,
    textDecorationLine: 'line-through',
  },
  stockPill: {
    backgroundColor: COLORS.emerald50,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  stockPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.emerald700,
  },
  reasonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  reasonChip: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  reasonChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.navy800,
  },
  recActions: {
    flexDirection: 'row',
    gap: 8,
  },
  addCartBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.gold500,
    borderRadius: 10,
    paddingVertical: 9,
  },
  addCartBtnAdded: {
    backgroundColor: COLORS.emerald700,
  },
  addCartText: {
    fontSize: 12,
    fontWeight: '900',
    color: COLORS.navy950,
  },
  viewBagBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    justifyContent: 'center',
  },
  viewBagText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.gold400,
  },
  detailsBtn: {
    borderWidth: 1,
    borderColor: COLORS.navy900,
    backgroundColor: COLORS.white,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    justifyContent: 'center',
  },
  detailsText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.navy900,
  },
});
