import { useEffect, useMemo, useRef, useState } from 'react';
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

export interface ComboBuilderItem {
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

interface ComboBuilderResponse {
  budget: number;
  totalPrice: number;
  remainingBudget: number;
  variationCount: number;
  lowestAvailablePrice: number | null;
  summary: string;
  comboItems: ComboBuilderItem[];
  catalogAddOns: ComboBuilderItem[];
}

interface AiComboBuilderSectionProps {
  onOpenProduct: (slug: string) => void;
  onOpenCart: () => void;
  embedded?: boolean;
}

const COMBO_RECIPIENTS = [
  'Wife',
  'Husband',
  'Mother',
  'Father',
  'Friend',
  'Child',
  'Girlfriend',
  'Boyfriend',
  'Couple',
  'Colleague',
] as const;

const COMBO_OCCASIONS = [
  'Birthday',
  'Anniversary',
  'Wedding',
  'Festival',
  'Housewarming',
  'Thank You',
  'Baby Shower',
  'Corporate',
] as const;

const BUDGET_OPTIONS = [1000, 1500, 2500, 3500, 5000] as const;

function AnimatedComboItemCard({
  item,
  index,
  onRemove,
  onOpenProduct,
}: {
  item: ComboBuilderItem;
  index: number;
  onRemove: () => void;
  onOpenProduct: () => void;
}) {
  const fade = useRef(new Animated.Value(0)).current;
  const slideY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 280,
        delay: index * 65,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(slideY, {
        toValue: 0,
        friction: 8,
        tension: 70,
        delay: index * 65,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [fade, slideY, index]);

  const imageUri = resolveMediaUrl(item.imageUrl);

  return (
    <Animated.View
      style={[
        styles.itemCard,
        { opacity: fade, transform: [{ translateY: slideY }] },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onOpenProduct}
        style={styles.itemLeft}
      >
        <View style={styles.itemThumbBox}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.itemThumb} resizeMode="cover" />
          ) : (
            <Ionicons name="gift-outline" size={20} color={COLORS.navy700} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={styles.itemCat} numberOfLines={1}>
            {item.categoryName} · {item.fitReason}
          </Text>
          <Text style={styles.itemName} numberOfLines={2}>
            {item.name}
          </Text>
          <View style={styles.itemPriceRow}>
            <Text style={styles.itemPrice}>₹{item.price}</Text>
            {item.mrp > item.price ? (
              <Text style={styles.itemMrp}>₹{item.mrp}</Text>
            ) : null}
            <View style={styles.itemStockBadge}>
              <Text style={styles.itemStockText}>✓ {item.availableQty} left</Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={onRemove}
        style={styles.removeBtn}
        accessibilityLabel={`Remove ${item.name} from hamper`}
      >
        <Ionicons name="trash-outline" size={14} color={COLORS.rose700} />
      </TouchableOpacity>
    </Animated.View>
  );
}

export function AiComboBuilderSection({
  onOpenProduct,
  onOpenCart,
  embedded = false,
}: AiComboBuilderSectionProps) {
  const addItem = useMobileCartStore((s) => s.addItem);

  const [expanded, setExpanded] = useState(embedded);
  const [recipient, setRecipient] = useState<string>('Wife');
  const [occasion, setOccasion] = useState<string>('Anniversary');
  const [budgetText, setBudgetText] = useState<string>('2500');
  const [variationSeed, setVariationSeed] = useState<number>(0);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [comboItems, setComboItems] = useState<ComboBuilderItem[]>([]);
  const [catalogAddOns, setCatalogAddOns] = useState<ComboBuilderItem[]>([]);
  const [activeBudget, setActiveBudget] = useState<number>(2500);
  const [summaryMsg, setSummaryMsg] = useState<string | null>(null);
  const [lowestAvailablePrice, setLowestAvailablePrice] = useState<number | null>(null);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [addedToCart, setAddedToCart] = useState(false);

  const sparklePulse = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparklePulse, {
          toValue: 1.07,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(sparklePulse, {
          toValue: 0.9,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sparklePulse]);

  const totalPrice = useMemo(
    () => Number(comboItems.reduce((sum, item) => sum + item.price, 0).toFixed(2)),
    [comboItems],
  );
  const remainingBudget = Number(Math.max(0, activeBudget - totalPrice).toFixed(2));
  const budgetPct = activeBudget > 0 ? Math.min(100, Math.round((totalPrice / activeBudget) * 100)) : 0;

  const availableAddOns = useMemo(() => {
    const chosenIds = new Set(comboItems.map((c) => c.productId));
    return catalogAddOns.filter((item) => !chosenIds.has(item.productId));
  }, [catalogAddOns, comboItems]);

  async function generateCombo(nextSeed: number, customBudget?: number) {
    const parsedBudget = customBudget ?? Number(budgetText.trim());
    setErrorMsg(null);
    setAddedToCart(false);

    if (Number.isNaN(parsedBudget) || parsedBudget <= 0) {
      setErrorMsg('Please enter a valid total gift budget greater than ₹0.');
      return;
    }

    setLoading(true);
    try {
      const res = await mobileApiFetch<ComboBuilderResponse>('/storefront/combo-builder', {
        method: 'POST',
        body: JSON.stringify({
          recipient,
          occasion,
          budget: parsedBudget,
          variationSeed: nextSeed,
        }),
      });
      if (!res.success || !res.data) {
        setErrorMsg(formatApiError(res.error, 'Could not build combo right now.'));
        return;
      }

      setActiveBudget(res.data.budget);
      setComboItems(res.data.comboItems);
      setCatalogAddOns(res.data.catalogAddOns);
      setSummaryMsg(res.data.summary);
      setLowestAvailablePrice(res.data.lowestAvailablePrice);
      setVariationSeed(nextSeed);
      setHasGenerated(true);
    } catch {
      setErrorMsg('Unable to reach backend server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleRemoveItem(productId: string) {
    setComboItems((prev) => prev.filter((item) => item.productId !== productId));
    setAddedToCart(false);
  }

  function handleAddExtraItem(item: ComboBuilderItem) {
    if (totalPrice + item.price > activeBudget) {
      setErrorMsg(
        `Adding "${item.name}" (₹${item.price}) would exceed your ₹${activeBudget} budget. Remove an item or raise your budget first.`,
      );
      return;
    }
    setErrorMsg(null);
    setAddedToCart(false);
    setComboItems((prev) => [...prev, item]);
  }

  function handleAddHamperToCart() {
    if (comboItems.length === 0) return;
    if (totalPrice > activeBudget) {
      setErrorMsg(`Hamper total ₹${totalPrice} exceeds ₹${activeBudget}. Adjust items first.`);
      return;
    }

    comboItems.forEach((item, idx) => {
      addItem({
        variantId: item.variantId,
        productName: item.name,
        variantName: item.variantName,
        sku: item.sku,
        unitPrice: item.price,
        quantity: 1,
        giftWrapRequired: idx === 0,
        giftMessage:
          idx === 0 ? `[AI Gift Hamper · ${recipient} · ${occasion}]` : undefined,
        imageUrl: resolveMediaUrl(item.imageUrl) ?? undefined,
      });
    });

    setAddedToCart(true);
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
            <Ionicons name="cube-outline" size={18} color={COLORS.navy950} />
          </Animated.View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.eyebrow}>AI HAMPER ARCHITECT · ZERO BUDGET OVERRUN</Text>
            <Text style={styles.title}>Build Your Own Gift Hamper ✨</Text>
            {!expanded ? (
              <Text style={styles.collapsedSub} numberOfLines={1}>
                Auto-curate multi-gift hampers within your exact budget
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
              {expanded ? 'Close ✕' : 'Build Hamper ▾'}
            </Text>
          </View>
        </TouchableOpacity>
      ) : null}

      {embedded || expanded ? (
        <View style={[styles.body, embedded && { padding: 0 }]}>
          {/* Recipient */}
          <View style={styles.block}>
            <Text style={styles.label}>1. Select Recipient</Text>
            <View style={styles.chipsWrap}>
              {COMBO_RECIPIENTS.map((r) => {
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

          {/* Occasion */}
          <View style={styles.block}>
            <Text style={styles.label}>2. Select Occasion</Text>
            <View style={styles.chipsWrap}>
              {COMBO_OCCASIONS.map((o) => {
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

          {/* Total Budget */}
          <View style={styles.block}>
            <Text style={styles.label}>3. Total Gift Budget (Never Exceeded)</Text>
            <View style={styles.chipsWrap}>
              {BUDGET_OPTIONS.map((amt) => {
                const active = Number(budgetText) === amt;
                return (
                  <TouchableOpacity
                    key={amt}
                    onPress={() => setBudgetText(String(amt))}
                    style={[styles.budgetPill, active && styles.budgetPillActive]}
                  >
                    <Text style={[styles.budgetPillText, active && styles.budgetPillTextActive]}>
                      ₹{amt}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.budgetInputBox}>
              <Text style={styles.budgetPrefix}>Total Budget ₹</Text>
              <TextInput
                value={budgetText}
                onChangeText={setBudgetText}
                keyboardType="number-pad"
                placeholder="e.g. 2500"
                placeholderTextColor={COLORS.slate400}
                style={[
                  styles.budgetInput,
                  Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
                ]}
              />
            </View>
          </View>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <View style={styles.ctaRow}>
            <TouchableOpacity
              onPress={() => void generateCombo(0)}
              disabled={loading}
              style={[styles.buildBtn, loading && { opacity: 0.7 }]}
            >
              {loading ? (
                <ActivityIndicator size="small" color={COLORS.navy950} />
              ) : (
                <Text style={styles.buildBtnText}>✨ Build Combo →</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void generateCombo(variationSeed + 1)}
              disabled={loading}
              style={[styles.surpriseBtn, loading && { opacity: 0.7 }]}
            >
              <Ionicons name="shuffle" size={15} color={COLORS.gold400} />
              <Text style={styles.surpriseBtnText}>Surprise Me</Text>
            </TouchableOpacity>
          </View>

          {/* Suggested Combo Result */}
          {hasGenerated ? (
            <View style={styles.resultSection}>
              <View style={styles.budgetMeterBox}>
                <View style={styles.meterRow}>
                  <Text style={styles.meterLabel}>
                    Hamper Total ({comboItems.length} item{comboItems.length === 1 ? '' : 's'})
                  </Text>
                  <Text style={styles.meterTotal}>
                    ₹{totalPrice} <Text style={styles.meterCap}>/ ₹{activeBudget}</Text>
                  </Text>
                </View>
                <View style={styles.meterTrack}>
                  <View style={[styles.meterFill, { width: `${budgetPct}%` }]} />
                </View>
                <View style={styles.meterSubRow}>
                  <Text style={styles.meterSub}>
                    Remaining budget: ₹{remainingBudget}
                  </Text>
                  <Text style={styles.meterGuarantee}>✓ Strictly within budget</Text>
                </View>
              </View>

              {summaryMsg ? <Text style={styles.summaryText}>{summaryMsg}</Text> : null}

              {comboItems.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>
                    {lowestAvailablePrice !== null
                      ? `No stocked items fit under ₹${activeBudget}. Try increasing your budget above ₹${lowestAvailablePrice}.`
                      : 'No stocked items are currently available.'}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {comboItems.map((item, idx) => (
                    <AnimatedComboItemCard
                      key={`${variationSeed}-${item.variantId}`}
                      item={item}
                      index={idx}
                      onRemove={() => handleRemoveItem(item.productId)}
                      onOpenProduct={() => onOpenProduct(item.slug)}
                    />
                  ))}
                </View>
              )}

              {/* Add / Swap Real Stocked Products Within Budget */}
              {availableAddOns.length > 0 ? (
                <View style={styles.addMoreWrap}>
                  <TouchableOpacity
                    onPress={() => setShowAddPicker((p) => !p)}
                    style={styles.addMoreToggle}
                  >
                    <Ionicons
                      name={showAddPicker ? 'remove-circle-outline' : 'add-circle-outline'}
                      size={16}
                      color={COLORS.navy900}
                    />
                    <Text style={styles.addMoreToggleText}>
                      {showAddPicker
                        ? 'Hide Available Gifts'
                        : `Add More Gifts (Remaining: ₹${remainingBudget})`}
                    </Text>
                  </TouchableOpacity>

                  {showAddPicker ? (
                    <View style={styles.addOnsList}>
                      {availableAddOns.slice(0, 8).map((addon) => {
                        const fits = totalPrice + addon.price <= activeBudget;
                        const addonImg = resolveMediaUrl(addon.imageUrl);
                        return (
                          <View key={addon.variantId} style={styles.addonRow}>
                            <View style={styles.addonThumbWrap}>
                              {addonImg ? (
                                <Image
                                  source={{ uri: addonImg }}
                                  style={styles.itemThumb}
                                  resizeMode="cover"
                                />
                              ) : (
                                <Ionicons name="gift-outline" size={16} color={COLORS.navy700} />
                              )}
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.addonName} numberOfLines={1}>
                                {addon.name}
                              </Text>
                              <Text style={styles.addonMeta}>
                                ₹{addon.price} · {addon.availableQty} in stock
                              </Text>
                            </View>
                            <TouchableOpacity
                              disabled={!fits}
                              onPress={() => handleAddExtraItem(addon)}
                              style={[styles.addonBtn, !fits && styles.addonBtnDisabled]}
                            >
                              <Text
                                style={[
                                  styles.addonBtnText,
                                  !fits && styles.addonBtnTextDisabled,
                                ]}
                              >
                                {fits ? '+ Add' : 'Over Budget'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* Add Complete Hamper to Cart */}
              {comboItems.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <TouchableOpacity
                    onPress={handleAddHamperToCart}
                    style={[styles.addCompleteBtn, addedToCart && styles.addCompleteBtnDone]}
                  >
                    <Ionicons
                      name={addedToCart ? 'checkmark-circle' : 'cart-outline'}
                      size={17}
                      color={addedToCart ? COLORS.white : COLORS.gold400}
                    />
                    <Text
                      style={[
                        styles.addCompleteBtnText,
                        addedToCart && { color: COLORS.white },
                      ]}
                    >
                      {addedToCart
                        ? `Added Complete Hamper (${comboItems.length}) to Cart ✓`
                        : `Add Complete Hamper to Cart (${comboItems.length} · ₹${totalPrice}) →`}
                    </Text>
                  </TouchableOpacity>

                  {addedToCart ? (
                    <TouchableOpacity onPress={onOpenCart} style={styles.viewCartBtn}>
                      <Text style={styles.viewCartBtnText}>Go to Cart &amp; Checkout →</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {!embedded ? (
            <TouchableOpacity
              onPress={() => setExpanded(false)}
              style={styles.bottomCollapseBtn}
            >
              <Ionicons name="chevron-up" size={15} color={COLORS.navy900} />
              <Text style={styles.bottomCollapseText}>Minimize Hamper Builder</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.navy900,
    shadowColor: COLORS.navy950,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  headerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.navy950,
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
  togglePillOpen: { backgroundColor: COLORS.gold500 },
  togglePillClose: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  togglePillText: { fontSize: 11, fontWeight: '900' },
  togglePillTextOpen: { color: COLORS.navy950 },
  togglePillTextClose: { color: COLORS.white },
  body: { padding: 14, gap: 12 },
  block: { gap: 7 },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.cream,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  pillActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  pillText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  pillTextActive: { color: COLORS.gold400 },
  budgetPill: {
    borderWidth: 1,
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.white,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  budgetPillActive: { backgroundColor: COLORS.gold500 },
  budgetPillText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  budgetPillTextActive: { color: COLORS.navy950, fontWeight: '900' },
  budgetInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: COLORS.cream,
  },
  budgetPrefix: { fontSize: 12, fontWeight: '800', color: COLORS.slate500 },
  budgetInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.navy900,
  },
  errorBox: {
    backgroundColor: COLORS.rose50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.rose700,
  },
  errorText: { fontSize: 12, fontWeight: '700', color: COLORS.rose700 },
  ctaRow: { flexDirection: 'row', gap: 8 },
  buildBtn: {
    flex: 1,
    backgroundColor: COLORS.gold500,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buildBtnText: { color: COLORS.navy950, fontSize: 13, fontWeight: '900' },
  surpriseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  surpriseBtnText: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },
  resultSection: {
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
    paddingTop: 12,
    gap: 10,
  },
  budgetMeterBox: {
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 6,
  },
  meterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meterLabel: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  meterTotal: { fontSize: 16, fontWeight: '900', color: COLORS.navy900 },
  meterCap: { fontSize: 12, fontWeight: '700', color: COLORS.slate500 },
  meterTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: COLORS.slate200,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: COLORS.gold500,
  },
  meterSubRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meterSub: { fontSize: 11, fontWeight: '700', color: COLORS.slate700 },
  meterGuarantee: { fontSize: 11, fontWeight: '800', color: COLORS.emerald700 },
  summaryText: { fontSize: 11, color: COLORS.slate500, lineHeight: 16 },
  emptyBox: { backgroundColor: COLORS.slate100, borderRadius: 10, padding: 12 },
  emptyText: { fontSize: 12, color: COLORS.slate700, textAlign: 'center' },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  itemLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemThumbBox: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemThumb: { width: '100%', height: '100%' },
  itemCat: { fontSize: 10, fontWeight: '700', color: COLORS.gold700 },
  itemName: { fontSize: 13, fontWeight: '800', color: COLORS.navy900, lineHeight: 17 },
  itemPriceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  itemPrice: { fontSize: 14, fontWeight: '900', color: COLORS.navy900 },
  itemMrp: { fontSize: 11, color: COLORS.slate400, textDecorationLine: 'line-through' },
  itemStockBadge: {
    backgroundColor: COLORS.emerald50,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  itemStockText: { fontSize: 10, fontWeight: '800', color: COLORS.emerald700 },
  removeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.rose50,
    borderWidth: 1,
    borderColor: COLORS.rose700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addMoreWrap: { gap: 8 },
  addMoreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.navy700,
    borderRadius: 10,
    paddingVertical: 9,
    backgroundColor: COLORS.navy50,
  },
  addMoreToggleText: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  addOnsList: {
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    padding: 8,
    backgroundColor: COLORS.white,
  },
  addonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  addonThumbWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addonName: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  addonMeta: { fontSize: 10, color: COLORS.slate500 },
  addonBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  addonBtnDisabled: { backgroundColor: COLORS.slate200 },
  addonBtnText: { fontSize: 11, fontWeight: '900', color: COLORS.navy950 },
  addonBtnTextDisabled: { color: COLORS.slate500 },
  addCompleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 12,
  },
  addCompleteBtnDone: { backgroundColor: COLORS.emerald700 },
  addCompleteBtnText: { color: COLORS.gold400, fontSize: 13, fontWeight: '900' },
  viewCartBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  viewCartBtnText: { color: COLORS.navy950, fontSize: 12, fontWeight: '900' },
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
  },
  bottomCollapseText: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
});
