import { Image, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTextInput as TextInput } from './AppTextInput';
import { resolveMediaUrl } from '../lib/api';
import { COLORS } from '../theme/colors';
import {
  getProductAvailableQty,
  type MobileProduct,
  type MobileProductVariant,
} from '../types/catalog';

export interface SelectedHamperEntry {
  product: MobileProduct;
  variant: MobileProductVariant;
  quantity: number;
}

export const COMBINE_RECIPIENTS = [
  'Wife / Anniversary Surprise',
  'Husband Surprise',
  'Girlfriend Surprise',
  'Boyfriend Surprise',
  'Best Friend Birthday',
  'Parents / Family',
  'Kids / Baby Gift',
  'Other',
] as const;

export const CARD_MESSAGE_TEMPLATES = [
  {
    label: 'Birthday',
    text: 'Happy Birthday! Wishing you a day filled with love, smiles, and sweet surprises.',
  },
  {
    label: 'Anniversary',
    text: 'Happy Anniversary! Thank you for making every moment together unforgettable.',
  },
  {
    label: 'Just Because',
    text: 'A handpicked little hamper to brighten your day — made just for you!',
  },
] as const;

export function getHamperWrapEntry(entries: SelectedHamperEntry[]): SelectedHamperEntry | null {
  if (entries.length === 0) return null;
  return entries.find((e) => e.quantity === 1) ?? entries[0]!;
}

export function getHamperWrapFee(
  entries: SelectedHamperEntry[],
  includeHamperWrap: boolean,
): { unitFee: number; totalFee: number; qtyMultiplier: number } {
  const target = getHamperWrapEntry(entries);
  if (!includeHamperWrap || !target) {
    return { unitFee: 49, totalFee: 0, qtyMultiplier: 0 };
  }
  const unitFee = Number(target.product.customizationConfig?.giftWrapFee ?? 49);
  return {
    unitFee,
    totalFee: unitFee * target.quantity,
    qtyMultiplier: target.quantity,
  };
}

export function CombineHeroCard({
  onQuickPick,
  onOpenSamples,
  hasProducts,
}: {
  onQuickPick: () => void;
  onOpenSamples: () => void;
  hasProducts: boolean;
}) {
  return (
    <View style={styles.heroCard}>
      <View style={styles.heroTopRow}>
        <View style={styles.heroPill}>
          <Text style={styles.heroPillText}>FASTEST DELIVERY · MIX &amp; MATCH STUDIO</Text>
        </View>
      </View>
      <Text style={styles.heroTitle}>Build Your Own Gift Hamper</Text>
      <Text style={styles.heroSub}>
        Pick your favourite in-stock gifts below, adjust quantities, preview your box total live, and
        we&apos;ll pack everything together with a free greeting card.
      </Text>
      <View style={styles.heroBtnRow}>
        <TouchableOpacity
          activeOpacity={0.88}
          disabled={!hasProducts}
          onPress={onQuickPick}
          style={[styles.quickPickBtn, !hasProducts && { opacity: 0.6 }]}
        >
          <Ionicons name="sparkles" size={14} color={COLORS.navy950} />
          <Text style={styles.quickPickBtnText}>Quick-Pick Starter Combo</Text>
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.85} onPress={onOpenSamples} style={styles.samplePillBtn}>
          <Ionicons name="images-outline" size={14} color={COLORS.gold400} />
          <Text style={styles.samplePillBtnText}>See Real Hampers →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function CombineStepBar({
  totalQty,
  isTwoColumn,
  onJumpToPreview,
}: {
  totalQty: number;
  isTwoColumn: boolean;
  onJumpToPreview: () => void;
}) {
  const stepTwoReady = totalQty > 0;
  return (
    <View style={styles.stepBar}>
      <View style={[styles.stepPill, styles.stepPillActive]}>
        <View style={[styles.stepNumCircle, styles.stepNumCircleActive]}>
          <Text style={[styles.stepNumText, styles.stepNumTextActive]}>1</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.stepTitleActive} numberOfLines={1}>
            Pick Gifts
          </Text>
          <Text style={styles.stepMetaActive} numberOfLines={1}>
            {totalQty > 0 ? `${totalQty} item${totalQty > 1 ? 's' : ''} in box` : 'Tap + Add below'}
          </Text>
        </View>
      </View>

      <Ionicons name="chevron-forward" size={16} color={COLORS.slate400} />

      <TouchableOpacity
        activeOpacity={isTwoColumn ? 1 : 0.85}
        disabled={isTwoColumn}
        onPress={onJumpToPreview}
        style={[styles.stepPill, stepTwoReady && styles.stepPillReady]}
      >
        <View style={[styles.stepNumCircle, stepTwoReady && styles.stepNumCircleReady]}>
          <Text style={[styles.stepNumText, stepTwoReady && styles.stepNumTextReady]}>2</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.stepTitle, stepTwoReady && styles.stepTitleReady]} numberOfLines={1}>
            Preview &amp; Card
          </Text>
          <Text style={[styles.stepMeta, stepTwoReady && styles.stepMetaReady]} numberOfLines={1}>
            {isTwoColumn ? 'Shown on right' : stepTwoReady ? 'Tap to finish ↓' : 'Wrap & price'}
          </Text>
        </View>
      </TouchableOpacity>
    </View>
  );
}

interface ProductRowProps {
  product: MobileProduct;
  variant: MobileProductVariant;
  quantity: number;
  onAdd: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
}

export function CombineProductRow({
  product,
  variant,
  quantity,
  onAdd,
  onIncrement,
  onDecrement,
}: ProductRowProps) {
  const avail = getProductAvailableQty(product);
  const unitPrice = Number(variant.discountPrice ?? variant.sellingPrice);
  const mrpPrice = Number(variant.mrp ?? 0);
  const hasSavings = mrpPrice > unitPrice;
  const thumb = resolveMediaUrl(product.images?.[0]?.url);
  const selected = quantity > 0;
  const canIncrement = quantity < avail;

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={selected ? undefined : onAdd}
      style={[styles.productCard, selected && styles.productCardActive]}
    >
      <View style={[styles.thumbBox, selected && styles.thumbBoxActive]}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={styles.thumbImg} resizeMode="cover" />
        ) : (
          <Ionicons name="gift-outline" size={20} color={COLORS.navy700} />
        )}
      </View>

      <View style={styles.productInfo}>
        <Text style={styles.productTitle} numberOfLines={2}>
          {product.name}
        </Text>
        <View style={styles.productSubRow}>
          <Text style={styles.productCat} numberOfLines={1}>
            {product.category?.name ?? 'Gift'}
          </Text>
          <Text style={[styles.stockTag, avail <= 5 && styles.stockTagLow]}>
            · {avail} in stock
          </Text>
        </View>
        <View style={styles.priceRow}>
          <Text style={styles.priceMain}>₹{unitPrice}</Text>
          {hasSavings ? <Text style={styles.priceMrp}>₹{mrpPrice}</Text> : null}
          {product.isCustomizable ? (
            <View style={styles.customBadge}>
              <Text style={styles.customBadgeText}>Customisable</Text>
            </View>
          ) : null}
        </View>
      </View>

      {selected ? (
        <View style={styles.stepperWrap}>
          <TouchableOpacity
            accessibilityLabel={`Decrease ${product.name} quantity`}
            onPress={onDecrement}
            style={styles.stepperBtn}
          >
            <Ionicons name={quantity === 1 ? 'trash-outline' : 'remove'} size={14} color={COLORS.navy900} />
          </TouchableOpacity>
          <Text style={styles.stepperQty}>{quantity}</Text>
          <TouchableOpacity
            accessibilityLabel={`Increase ${product.name} quantity`}
            disabled={!canIncrement}
            onPress={onIncrement}
            style={[styles.stepperBtn, !canIncrement && { opacity: 0.4 }]}
          >
            <Ionicons name="add" size={14} color={COLORS.navy900} />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity activeOpacity={0.85} onPress={onAdd} style={styles.addBtn}>
          <Ionicons name="add" size={14} color={COLORS.navy950} />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

interface StepTwoPanelProps {
  selectedEntries: SelectedHamperEntry[];
  itemsSubtotal: number;
  totalQty: number;
  recipient: string;
  customRecipient: string;
  onSelectRecipient: (val: string) => void;
  onChangeCustomRecipient: (val: string) => void;
  targetDateLabel: string;
  onChangeTargetDateLabel: (val: string) => void;
  cardMessage: string;
  onChangeCardMessage: (val: string) => void;
  includeHamperWrap: boolean;
  onToggleHamperWrap: (val: boolean) => void;
  includeResin: boolean;
  onToggleResin: (val: boolean) => void;
  onIncrementEntry: (variantId: string) => void;
  onDecrementEntry: (variantId: string) => void;
  onRemoveEntry: (variantId: string) => void;
  onClearAll: () => void;
  onQuickPick: () => void;
  onAddToBag: () => void;
  onGoToCart: () => void;
  bagFeedback: { type: 'success' | 'error'; text: string } | null;
}

export function CombineStepTwoPanel({
  selectedEntries,
  itemsSubtotal,
  totalQty,
  recipient,
  customRecipient,
  onSelectRecipient,
  onChangeCustomRecipient,
  targetDateLabel,
  onChangeTargetDateLabel,
  cardMessage,
  onChangeCardMessage,
  includeHamperWrap,
  onToggleHamperWrap,
  includeResin,
  onToggleResin,
  onIncrementEntry,
  onDecrementEntry,
  onRemoveEntry,
  onClearAll,
  onQuickPick,
  onAddToBag,
  onGoToCart,
  bagFeedback,
}: StepTwoPanelProps) {
  const wrapInfo = getHamperWrapFee(selectedEntries, includeHamperWrap);
  const hamperTotal = selectedEntries.length > 0 ? itemsSubtotal + wrapInfo.totalFee : 0;
  const freeShippingRemaining = hamperTotal > 0 && hamperTotal < 999 ? 999 - hamperTotal : 0;

  return (
    <View style={styles.stepTwoCard}>
      <View style={styles.stepTwoHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.stepTwoTitle}>2. Your Hamper Preview &amp; Card</Text>
          <Text style={styles.stepTwoSub}>
            Review your items, personalise a free card &amp; see exact pricing
          </Text>
        </View>
        {selectedEntries.length > 0 ? (
          <TouchableOpacity onPress={onClearAll} style={styles.clearBtn}>
            <Text style={styles.clearBtnText}>Clear</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Visual Hamper Box Preview */}
      {selectedEntries.length === 0 ? (
        <View style={styles.emptyPreviewBox}>
          <Ionicons name="gift-outline" size={28} color={COLORS.gold600} />
          <Text style={styles.emptyPreviewTitle}>Your hamper box is waiting</Text>
          <Text style={styles.emptyPreviewSub}>
            Add 1 or more gifts from Step 1 (2+ items make a great gift hamper!), or try a quick
            starter combo.
          </Text>
          <TouchableOpacity onPress={onQuickPick} style={styles.emptyQuickBtn}>
            <Ionicons name="sparkles" size={13} color={COLORS.navy950} />
            <Text style={styles.emptyQuickBtnText}>Auto-Pick 2 Starter Gifts</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.previewListBox}>
          <View style={styles.previewBoxBanner}>
            <Ionicons name="cube-outline" size={15} color={COLORS.gold400} />
            <Text style={styles.previewBoxBannerText}>
              Inside Your Hamper ({totalQty} item{totalQty > 1 ? 's' : ''})
            </Text>
          </View>

          {selectedEntries.map(({ product: p, variant: v, quantity }) => {
            const avail = getProductAvailableQty(p);
            const unitPrice = Number(v.discountPrice ?? v.sellingPrice);
            const thumb = resolveMediaUrl(p.images?.[0]?.url);
            return (
              <View key={v.id} style={styles.previewItemRow}>
                <View style={styles.previewThumbWrap}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.thumbImg} resizeMode="cover" />
                  ) : (
                    <Ionicons name="gift-outline" size={16} color={COLORS.navy700} />
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.previewItemName} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.previewItemMeta}>
                    ₹{unitPrice} × {quantity} = ₹{unitPrice * quantity}
                  </Text>
                </View>
                <View style={styles.miniStepper}>
                  <TouchableOpacity
                    onPress={() => onDecrementEntry(v.id)}
                    style={styles.miniStepBtn}
                  >
                    <Text style={styles.miniStepTxt}>−</Text>
                  </TouchableOpacity>
                  <Text style={styles.miniStepVal}>{quantity}</Text>
                  <TouchableOpacity
                    disabled={quantity >= avail}
                    onPress={() => onIncrementEntry(v.id)}
                    style={[styles.miniStepBtn, quantity >= avail && { opacity: 0.35 }]}
                  >
                    <Text style={styles.miniStepTxt}>+</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  accessibilityLabel={`Remove ${p.name}`}
                  onPress={() => onRemoveEntry(v.id)}
                  style={styles.removeEntryBtn}
                >
                  <Ionicons name="close" size={15} color={COLORS.slate500} />
                </TouchableOpacity>
              </View>
            );
          })}

          {selectedEntries.length === 1 && totalQty === 1 ? (
            <View style={styles.comboTip}>
              <Ionicons name="bulb-outline" size={14} color={COLORS.gold700} />
              <Text style={styles.comboTipText}>
                Tip: Add 1 more gift (like chocolates, frame or mug) for a fuller combo hamper!
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {/* Recipient / Occasion Quick Chips */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionLabel}>Who is this surprise for?</Text>
        <View style={styles.chipWrap}>
          {COMBINE_RECIPIENTS.map((r) => {
            const active = recipient === r;
            return (
              <TouchableOpacity
                key={r}
                onPress={() => onSelectRecipient(r)}
                style={[styles.occChip, active && styles.occChipActive]}
              >
                <Text style={[styles.occChipText, active && styles.occChipTextActive]}>{r}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {recipient === 'Other' ? (
          <TextInput
            placeholder="Specify recipient or occasion (e.g. Teacher, Boss, Sister)"
            value={customRecipient}
            onChangeText={onChangeCustomRecipient}
            style={styles.input}
          />
        ) : null}
      </View>

      {/* Target Delivery Speed */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionLabel}>When do you need delivery? (Fastest Delivery)</Text>
        <View style={styles.chipWrap}>
          {(['Today (Same-Day Nanded)', 'Tomorrow (Fastest Express)', 'Custom Date'] as const).map(
            (opt) => {
              const active = targetDateLabel === opt;
              return (
                <TouchableOpacity
                  key={opt}
                  onPress={() => onChangeTargetDateLabel(opt)}
                  style={[styles.occChip, active && styles.occChipActive]}
                >
                  <Text style={[styles.occChipText, active && styles.occChipTextActive]}>
                    {opt}
                  </Text>
                </TouchableOpacity>
              );
            },
          )}
        </View>
      </View>

      {/* Free Greeting Card + Message Templates */}
      <View style={styles.sectionBlock}>
        <View style={styles.labelRow}>
          <Text style={styles.sectionLabel}>Greeting Card Message</Text>
          <View style={styles.freeTag}>
            <Text style={styles.freeTagText}>FREE</Text>
          </View>
        </View>
        <View style={styles.chipWrap}>
          {CARD_MESSAGE_TEMPLATES.map((tpl) => (
            <TouchableOpacity
              key={tpl.label}
              onPress={() => onChangeCardMessage(tpl.text)}
              style={styles.tplChip}
            >
              <Ionicons name="create-outline" size={12} color={COLORS.navy900} />
              <Text style={styles.tplChipText}>Use {tpl.label} Note</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          placeholder="Write your heartfelt card message or custom name to print..."
          value={cardMessage}
          onChangeText={onChangeCardMessage}
          multiline
          style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
        />
      </View>

      {/* Packaging & Resin Toggles */}
      <View style={styles.toggleCard}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.toggleTitle}>Luxury Gift Hamper Box &amp; Ribbon Wrap</Text>
          <Text style={styles.toggleSub}>
            Packs items together with filler &amp; satin ribbon (+₹{wrapInfo.unitFee}
            {wrapInfo.qtyMultiplier > 1 ? ` × ${wrapInfo.qtyMultiplier}` : ''})
          </Text>
        </View>
        <Switch
          value={includeHamperWrap}
          onValueChange={onToggleHamperWrap}
          trackColor={{ false: COLORS.slate200, true: COLORS.gold500 }}
          thumbColor={includeHamperWrap ? COLORS.navy900 : COLORS.white}
        />
      </View>

      <View style={[styles.toggleCard, styles.toggleCardGold]}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.toggleTitle}>Include Fastest Resin / Handmade Pre-Book</Text>
          <Text style={styles.toggleSub}>
            Adds custom resin/handmade studio preparation note for our makers
          </Text>
        </View>
        <Switch
          value={includeResin}
          onValueChange={onToggleResin}
          trackColor={{ false: COLORS.slate200, true: COLORS.gold500 }}
          thumbColor={includeResin ? COLORS.navy900 : COLORS.white}
        />
      </View>

      {/* Transparent Price Breakdown */}
      <View style={styles.summaryBox}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Selected Gifts ({totalQty} items)</Text>
          <Text style={styles.summaryVal}>₹{itemsSubtotal}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Luxury Box &amp; Gift Wrap</Text>
          <Text style={styles.summaryVal}>
            {selectedEntries.length > 0 && includeHamperWrap ? `₹${wrapInfo.totalFee}` : '₹0'}
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Personalised Greeting Card</Text>
          <Text style={[styles.summaryVal, { color: COLORS.emerald700 }]}>FREE</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryRow}>
          <Text style={styles.summaryTotalLabel}>Estimated Hamper Total</Text>
          <Text style={styles.summaryTotalVal}>₹{hamperTotal}</Text>
        </View>
        {freeShippingRemaining > 0 ? (
          <Text style={styles.shippingHint}>
            Add ₹{freeShippingRemaining} more to unlock FREE delivery (orders ₹999+)!
          </Text>
        ) : hamperTotal >= 999 ? (
          <Text style={[styles.shippingHint, { color: COLORS.emerald700 }]}>
            ✓ Unlocked FREE express delivery on this hamper!
          </Text>
        ) : null}
      </View>

      {/* Primary Add CTA */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onAddToBag}
        style={[styles.primaryCta, selectedEntries.length === 0 && styles.primaryCtaMuted]}
      >
        <Ionicons name="bag-add-outline" size={18} color={COLORS.gold400} />
        <Text style={styles.primaryCtaText}>
          {selectedEntries.length === 0
            ? 'Select Gifts Above to Build Hamper'
            : `Add Hamper to Bag (${totalQty} item${totalQty > 1 ? 's' : ''} · ₹${hamperTotal}) →`}
        </Text>
      </TouchableOpacity>

      {bagFeedback ? (
        <View
          style={[
            styles.feedbackBox,
            bagFeedback.type === 'success' ? styles.feedbackOk : styles.feedbackErr,
          ]}
        >
          <Text
            style={[
              styles.feedbackText,
              { color: bagFeedback.type === 'success' ? COLORS.emerald700 : COLORS.rose700 },
            ]}
          >
            {bagFeedback.text}
          </Text>
          {bagFeedback.type === 'success' ? (
            <TouchableOpacity onPress={onGoToCart} style={styles.viewCartBtn}>
              <Text style={styles.viewCartBtnText}>View Cart &amp; Checkout →</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    backgroundColor: COLORS.navy900,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    gap: 8,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroPill: {
    backgroundColor: 'rgba(234, 179, 8, 0.18)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.4)',
  },
  heroPillText: { color: COLORS.gold400, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  heroTitle: { color: COLORS.white, fontSize: 19, fontWeight: '900', lineHeight: 24 },
  heroSub: { color: COLORS.navy100, fontSize: 12, lineHeight: 18 },
  heroBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  quickPickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.gold500,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  quickPickBtnText: { color: COLORS.navy950, fontSize: 12, fontWeight: '900' },
  samplePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.navy800,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.navy700,
  },
  samplePillBtnText: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },

  stepBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  stepPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: COLORS.cream,
  },
  stepPillActive: {
    backgroundColor: COLORS.navy900,
  },
  stepPillReady: {
    backgroundColor: COLORS.gold50,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  stepNumCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumCircleActive: { backgroundColor: COLORS.gold500 },
  stepNumCircleReady: { backgroundColor: COLORS.navy900 },
  stepNumText: { fontSize: 11, fontWeight: '900', color: COLORS.slate700 },
  stepNumTextActive: { color: COLORS.navy950 },
  stepNumTextReady: { color: COLORS.gold400 },
  stepTitleActive: { fontSize: 12, fontWeight: '800', color: COLORS.white },
  stepMetaActive: { fontSize: 10, color: COLORS.gold400, fontWeight: '700' },
  stepTitle: { fontSize: 12, fontWeight: '800', color: COLORS.slate700 },
  stepTitleReady: { color: COLORS.navy900 },
  stepMeta: { fontSize: 10, color: COLORS.slate500 },
  stepMetaReady: { color: COLORS.gold700, fontWeight: '700' },

  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.white,
  },
  productCardActive: {
    backgroundColor: COLORS.gold50,
    borderColor: COLORS.gold500,
  },
  thumbBox: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: COLORS.navy50,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbBoxActive: { borderColor: COLORS.gold500 },
  thumbImg: { width: '100%', height: '100%' },
  productInfo: { flex: 1, minWidth: 0, gap: 2 },
  productTitle: { fontSize: 13, fontWeight: '800', color: COLORS.navy900, lineHeight: 17 },
  productSubRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  productCat: { fontSize: 11, color: COLORS.slate500, maxWidth: 140 },
  stockTag: { fontSize: 10, fontWeight: '700', color: COLORS.slate500 },
  stockTagLow: { color: COLORS.emerald700 },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  priceMain: { fontSize: 13, fontWeight: '900', color: COLORS.navy900 },
  priceMrp: {
    fontSize: 11,
    color: COLORS.slate400,
    textDecorationLine: 'line-through',
  },
  customBadge: {
    backgroundColor: COLORS.navy50,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  customBadgeText: { fontSize: 9, fontWeight: '800', color: COLORS.navy700 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.gold500,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addBtnText: { fontSize: 12, fontWeight: '900', color: COLORS.navy950 },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.navy900,
    overflow: 'hidden',
  },
  stepperBtn: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperQty: {
    minWidth: 20,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '900',
    color: COLORS.navy900,
  },

  stepTwoCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 12,
  },
  stepTwoHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  stepTwoTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  stepTwoSub: { fontSize: 11, color: COLORS.slate500, marginTop: 2 },
  clearBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.rose50,
  },
  clearBtnText: { fontSize: 11, fontWeight: '800', color: COLORS.rose700 },

  emptyPreviewBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.gold50,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 6,
  },
  emptyPreviewTitle: { fontSize: 13, fontWeight: '800', color: COLORS.navy900 },
  emptyPreviewSub: {
    fontSize: 11,
    color: COLORS.slate700,
    textAlign: 'center',
    lineHeight: 16,
  },
  emptyQuickBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.gold500,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  emptyQuickBtnText: { fontSize: 12, fontWeight: '900', color: COLORS.navy950 },

  previewListBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.cream,
    overflow: 'hidden',
  },
  previewBoxBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  previewBoxBannerText: { fontSize: 12, fontWeight: '800', color: COLORS.gold400 },
  previewItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
    backgroundColor: COLORS.white,
  },
  previewThumbWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewItemName: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  previewItemMeta: { fontSize: 11, color: COLORS.slate500, fontWeight: '600' },
  miniStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 8,
    backgroundColor: COLORS.cream,
  },
  miniStepBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  miniStepTxt: { fontSize: 13, fontWeight: '900', color: COLORS.navy900 },
  miniStepVal: { fontSize: 12, fontWeight: '800', color: COLORS.navy900, minWidth: 16, textAlign: 'center' },
  removeEntryBtn: { padding: 4 },
  comboTip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.gold50,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: COLORS.gold100,
  },
  comboTipText: { flex: 1, fontSize: 11, color: COLORS.gold700, fontWeight: '700' },

  sectionBlock: { gap: 6 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  freeTag: {
    backgroundColor: COLORS.emerald50,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.emerald700,
  },
  freeTagText: { fontSize: 10, fontWeight: '900', color: COLORS.emerald700 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  occChip: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: COLORS.cream,
  },
  occChipActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.navy900,
  },
  occChipText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  occChipTextActive: { color: COLORS.gold400, fontWeight: '800' },
  tplChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.gold50,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  tplChipText: { fontSize: 10, fontWeight: '800', color: COLORS.navy900 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.navy900,
    backgroundColor: COLORS.cream,
  },

  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 12,
    padding: 10,
    backgroundColor: COLORS.white,
  },
  toggleCardGold: {
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.gold50,
  },
  toggleTitle: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  toggleSub: { fontSize: 10, color: COLORS.slate500, marginTop: 2, lineHeight: 14 },

  summaryBox: {
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 6,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontSize: 12, color: COLORS.slate700 },
  summaryVal: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  summaryDivider: { height: 1, backgroundColor: COLORS.slate200, marginVertical: 2 },
  summaryTotalLabel: { fontSize: 14, fontWeight: '900', color: COLORS.navy900 },
  summaryTotalVal: { fontSize: 17, fontWeight: '900', color: COLORS.navy900 },
  shippingHint: { fontSize: 11, fontWeight: '700', color: COLORS.gold700, marginTop: 2 },

  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  primaryCtaMuted: {
    backgroundColor: COLORS.navy800,
    opacity: 0.78,
  },
  primaryCtaText: { color: COLORS.gold400, fontSize: 13, fontWeight: '900', textAlign: 'center' },
  feedbackBox: {
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    gap: 8,
  },
  feedbackOk: { backgroundColor: COLORS.emerald50, borderColor: COLORS.emerald700 },
  feedbackErr: { backgroundColor: COLORS.rose50, borderColor: COLORS.rose700 },
  feedbackText: { fontSize: 12, fontWeight: '700' },
  viewCartBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  viewCartBtnText: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },
});
