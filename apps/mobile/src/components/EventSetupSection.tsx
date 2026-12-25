import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTextInput as TextInput } from './AppTextInput';
import type { SelectedHamperEntry } from './CombineHamperSection';
import { resolveMediaUrl } from '../lib/api';
import { COLORS } from '../theme/colors';
import { getProductAvailableQty } from '../types/catalog';

export const EVENT_TYPE_OPTIONS = [
  'Birthday Party',
  'Kids Birthday Theme',
  'Anniversary / Couple Room Surprise',
  'Baby Shower Celebration',
  'Opening Ceremony Event',
  'Small Home Function',
  'Other',
] as const;

export const DECOR_SETUP_TIERS = [
  {
    id: 'basic',
    name: 'Basic Balloon & Banner Room Setup',
    priceTag: 'From ₹499',
    feeNote: 'Setup charges vary (~₹499 onwards based on room size)',
  },
  {
    id: 'standard',
    name: 'Birthday / Anniversary Backdrop + Light Arch Setup',
    priceTag: 'From ₹999',
    feeNote: 'Setup charges vary (~₹999 onwards based on theme)',
  },
  {
    id: 'wedding-bedroom',
    name: 'Wedding Night Bedroom Decoration Setup',
    priceTag: 'From ₹1,499',
    feeNote: 'Setup charges vary (~₹1,499 onwards based on floral & light theme)',
  },
  {
    id: 'grand',
    name: 'Full Hall / Opening Ceremony Event Decoration',
    priceTag: 'Custom Quote',
    feeNote: 'Custom event quote confirmed by our Nanded decor team',
  },
] as const;

export type DecorSetupTierId = (typeof DECOR_SETUP_TIERS)[number]['id'];

const POPULAR_NANDED_AREAS = ['Nanded City', 'Vazirabad', 'CIDCO', 'Shivaji Nagar'] as const;
const QUICK_START_TIMES = ['4:00 PM', '5:00 PM', '6:00 PM', '7:00 PM', '8:00 PM'] as const;

export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatArrivalWindow(eventTime: string): string {
  const raw = eventTime.trim().toUpperCase();
  const ampmMatch = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  let hh = Number.NaN;
  let mm = Number.NaN;

  if (ampmMatch) {
    let parsedH = Number(ampmMatch[1]);
    mm = Number(ampmMatch[2]);
    const period = ampmMatch[3];
    if (parsedH >= 1 && parsedH <= 12 && mm >= 0 && mm < 60) {
      if (period === 'PM' && parsedH !== 12) parsedH += 12;
      if (period === 'AM' && parsedH === 12) parsedH = 0;
      hh = parsedH;
    }
  } else {
    const h24Match = raw.match(/^(\d{1,2}):(\d{2})$/);
    if (h24Match) {
      const parsedH = Number(h24Match[1]);
      const parsedM = Number(h24Match[2]);
      if (parsedH >= 0 && parsedH < 24 && parsedM >= 0 && parsedM < 60) {
        hh = parsedH;
        mm = parsedM;
      }
    }
  }

  if (Number.isNaN(hh) || Number.isNaN(mm)) {
    return '3–4 hours before event';
  }

  const fmt = (hour24: number) => {
    const hNorm = ((hour24 % 24) + 24) % 24;
    const period = hNorm >= 12 ? 'PM' : 'AM';
    const h12 = hNorm % 12 || 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${period}`;
  };

  return `${fmt(hh - 4)} – ${fmt(hh - 3)} (3–4 hrs prior)`;
}

export function EventSetupHeroCard({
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
      <View style={styles.heroPill}>
        <Text style={styles.heroPillText}>3–4 HOURS BEFORE EVENT · NANDED VENUE SETUP</Text>
      </View>
      <Text style={styles.heroTitle}>Birthday &amp; Small Event Decoration Setup</Text>
      <Text style={styles.heroDesc}>
        Choose your event schedule &amp; setup tier, add decor or gift items to combine, and our
        team arrives 3–4 hours early to install balloons, arches &amp; light boards at your venue.
      </Text>
      <View style={styles.heroBtnRow}>
        <TouchableOpacity
          activeOpacity={0.88}
          disabled={!hasProducts}
          onPress={onQuickPick}
          style={[styles.heroPrimaryPill, !hasProducts && { opacity: 0.6 }]}
        >
          <Ionicons name="sparkles" size={14} color={COLORS.navy950} />
          <Text style={styles.heroPrimaryPillText}>Quick-Pick Party Combo</Text>
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.85} onPress={onOpenSamples} style={styles.heroSampleLink}>
          <Ionicons name="images-outline" size={14} color={COLORS.gold400} />
          <Text style={styles.heroSampleText}>Real Setup Photos →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function EventSetupStepBar({
  totalQty,
  isTwoColumn,
  onJumpToStepOne,
  onJumpToStepTwo,
}: {
  totalQty: number;
  isTwoColumn: boolean;
  onJumpToStepOne: () => void;
  onJumpToStepTwo: () => void;
}) {
  const ready = totalQty > 0;
  return (
    <View style={styles.stepBar}>
      <TouchableOpacity
        activeOpacity={isTwoColumn ? 1 : 0.85}
        disabled={isTwoColumn}
        onPress={onJumpToStepOne}
        style={[styles.stepPill, styles.stepPillActive]}
      >
        <View style={[styles.stepNumCircle, styles.stepNumCircleActive]}>
          <Text style={[styles.stepNumText, styles.stepNumTextActive]}>1</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.stepTitleActive} numberOfLines={1}>
            Event &amp; Package
          </Text>
          <Text style={styles.stepMetaActive} numberOfLines={1}>
            Date, time &amp; tier
          </Text>
        </View>
      </TouchableOpacity>

      <Ionicons name="chevron-forward" size={16} color={COLORS.slate400} />

      <TouchableOpacity
        activeOpacity={isTwoColumn ? 1 : 0.85}
        disabled={isTwoColumn}
        onPress={onJumpToStepTwo}
        style={[styles.stepPill, ready && styles.stepPillReady]}
      >
        <View style={[styles.stepNumCircle, ready && styles.stepNumCircleReady]}>
          <Text style={[styles.stepNumText, ready && styles.stepNumTextReady]}>2</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.stepTitle, ready && styles.stepTitleReady]} numberOfLines={1}>
            Pick Items &amp; Book
          </Text>
          <Text style={[styles.stepMeta, ready && styles.stepMetaReady]} numberOfLines={1}>
            {isTwoColumn
              ? `${totalQty} item${totalQty === 1 ? '' : 's'} on right`
              : ready
                ? `${totalQty} added · Tap ↓`
                : 'Decor & WhatsApp'}
          </Text>
        </View>
      </TouchableOpacity>
    </View>
  );
}

interface StepOneProps {
  eventType: string;
  onChangeEventType: (val: string) => void;
  customEventType?: string;
  onChangeCustomEventType?: (val: string) => void;
  venue: string;
  onChangeVenue: (val: string) => void;
  eventDate: string;
  onChangeEventDate: (val: string) => void;
  eventTime: string;
  onChangeEventTime: (val: string) => void;
  setupTier: DecorSetupTierId;
  onChangeSetupTier: (val: DecorSetupTierId) => void;
  decorNotes: string;
  onChangeDecorNotes: (val: string) => void;
  errorText?: string | null;
}

export function EventSetupStepOneCard({
  eventType,
  onChangeEventType,
  customEventType = '',
  onChangeCustomEventType,
  venue,
  onChangeVenue,
  eventDate,
  onChangeEventDate,
  eventTime,
  onChangeEventTime,
  setupTier,
  onChangeSetupTier,
  decorNotes,
  onChangeDecorNotes,
  errorText,
}: StepOneProps) {
  const todayIso = getLocalIsoDate(0);
  const tomorrowIso = getLocalIsoDate(1);
  const dayAfterIso = getLocalIsoDate(2);
  const arrivalWindow = formatArrivalWindow(eventTime);

  return (
    <View style={styles.stepOneCard}>
      <View style={styles.stepOneHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.stepOneTitle}>1. Event Schedule &amp; Setup Package</Text>
          <Text style={styles.stepOneSub}>
            Tell us what we&apos;re celebrating, where in Nanded, and your start time
          </Text>
        </View>
      </View>

      {errorText ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={COLORS.rose700} />
          <Text style={styles.errorText}>{errorText}</Text>
        </View>
      ) : null}

      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Event Type</Text>
        <View style={styles.chipWrap}>
          {EVENT_TYPE_OPTIONS.map((opt) => {
            const active = eventType === opt;
            return (
              <TouchableOpacity
                key={opt}
                onPress={() => onChangeEventType(opt)}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                  {opt}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {eventType === 'Other' && onChangeCustomEventType ? (
          <TextInput
            placeholder="Specify event type (e.g. Engagement, Naming Ceremony, Farewell)"
            value={customEventType}
            onChangeText={onChangeCustomEventType}
            style={styles.input}
          />
        ) : null}
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Venue / Area in Nanded</Text>
        <TextInput
          placeholder="Area / Address (e.g. Vazirabad, Nanded)"
          value={venue}
          onChangeText={onChangeVenue}
          style={styles.input}
        />
        <View style={styles.quickPickRow}>
          {POPULAR_NANDED_AREAS.map((area) => {
            const active = venue.trim().toLowerCase() === area.toLowerCase();
            return (
              <TouchableOpacity
                key={area}
                onPress={() => onChangeVenue(area)}
                style={[styles.miniPill, active && styles.miniPillActive]}
              >
                <Text style={[styles.miniPillText, active && styles.miniPillTextActive]}>
                  {area}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.dateTimeGrid}>
        <View style={styles.dateTimeCol}>
          <Text style={styles.fieldLabel}>Event Date</Text>
          <TextInput
            placeholder="YYYY-MM-DD"
            value={eventDate}
            onChangeText={onChangeEventDate}
            style={styles.input}
          />
          <View style={styles.quickPickRow}>
            {[
              { label: 'Today', iso: todayIso },
              { label: 'Tomorrow', iso: tomorrowIso },
              { label: '+2 Days', iso: dayAfterIso },
            ].map((d) => {
              const active = eventDate === d.iso;
              return (
                <TouchableOpacity
                  key={d.label}
                  onPress={() => onChangeEventDate(d.iso)}
                  style={[styles.miniPill, active && styles.miniPillActive]}
                >
                  <Text style={[styles.miniPillText, active && styles.miniPillTextActive]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.dateTimeCol}>
          <Text style={styles.fieldLabel}>Event Start Time</Text>
          <TextInput
            placeholder="e.g. 5:00 PM"
            value={eventTime}
            onChangeText={onChangeEventTime}
            style={styles.input}
          />
          <View style={styles.quickPickRow}>
            {QUICK_START_TIMES.map((slot) => {
              const active = eventTime.trim().toUpperCase() === slot;
              return (
                <TouchableOpacity
                  key={slot}
                  onPress={() => onChangeEventTime(slot)}
                  style={[styles.miniPill, active && styles.miniPillActive]}
                >
                  <Text style={[styles.miniPillText, active && styles.miniPillTextActive]}>
                    {slot}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      <View style={styles.arrivalBanner}>
        <Ionicons name="time-outline" size={16} color={COLORS.emerald700} />
        <Text style={styles.arrivalText}>Team Setup Arrival: {arrivalWindow}</Text>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Decoration Setup Package</Text>
        <View style={styles.tierList}>
          {DECOR_SETUP_TIERS.map((tier) => {
            const active = setupTier === tier.id;
            return (
              <TouchableOpacity
                key={tier.id}
                activeOpacity={0.85}
                onPress={() => onChangeSetupTier(tier.id)}
                style={[styles.tierCard, active && styles.tierCardActive]}
              >
                <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                  {active ? <View style={styles.radioInner} /> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.tierTopRow}>
                    <Text style={[styles.tierName, active && styles.tierNameActive]}>
                      {tier.name}
                    </Text>
                    <View style={[styles.tierBadge, active && styles.tierBadgeActive]}>
                      <Text style={[styles.tierBadgeText, active && styles.tierBadgeTextActive]}>
                        {tier.priceTag}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.tierFeeNote}>{tier.feeNote}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Theme &amp; Balloon Notes (Optional)</Text>
        <TextInput
          placeholder="Balloon colors, theme name, age/name banner details (Optional)..."
          value={decorNotes}
          onChangeText={onChangeDecorNotes}
          multiline
          style={[styles.input, { minHeight: 62, textAlignVertical: 'top' }]}
        />
      </View>
    </View>
  );
}

interface FooterActionsProps {
  eventType: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  setupTier: DecorSetupTierId;
  selectedEntries: SelectedHamperEntry[];
  totalQty: number;
  selectedTotal: number;
  errorText?: string | null;
  onIncrementEntry: (variantId: string) => void;
  onDecrementEntry: (variantId: string) => void;
  onRemoveEntry: (variantId: string) => void;
  onClearAll: () => void;
  onWhatsAppQuote: () => void;
  onBookSetup: () => void;
}

export function EventSetupFooterActions({
  eventType,
  eventDate,
  eventTime,
  venue,
  setupTier,
  selectedEntries,
  totalQty,
  selectedTotal,
  errorText,
  onIncrementEntry,
  onDecrementEntry,
  onRemoveEntry,
  onClearAll,
  onWhatsAppQuote,
  onBookSetup,
}: FooterActionsProps) {
  const tierObj = DECOR_SETUP_TIERS.find((t) => t.id === setupTier) ?? DECOR_SETUP_TIERS[0];
  const arrivalWindow = formatArrivalWindow(eventTime);

  return (
    <View style={styles.stepTwoFooter}>
      {/* Live Booking Preview Card */}
      <View style={styles.previewCard}>
        <View style={styles.previewHeader}>
          <Ionicons name="sparkles-outline" size={15} color={COLORS.gold400} />
          <Text style={styles.previewHeaderTitle}>Live Event Setup Summary</Text>
          {selectedEntries.length > 0 ? (
            <TouchableOpacity onPress={onClearAll}>
              <Text style={styles.previewClear}>Clear Items</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.previewScheduleBody}>
          <Text style={styles.previewScheduleLine}>
            <Text style={styles.previewBold}>{eventType}</Text> · {eventDate} at {eventTime}
          </Text>
          <Text style={styles.previewScheduleSub}>
            Venue: {venue.trim() || 'Enter venue in Step 1'} · Arrival: {arrivalWindow}
          </Text>
          <Text style={styles.previewScheduleSub}>
            Package: {tierObj.name} ({tierObj.priceTag})
          </Text>
        </View>

        {selectedEntries.length === 0 ? (
          <View style={styles.emptyItemsNote}>
            <Text style={styles.emptyItemsText}>
              No decor/gift items added yet. Tap <Text style={styles.previewBold}>+ Add</Text> above
              to include items in your setup order, OR request a setup-only quote on WhatsApp below.
            </Text>
          </View>
        ) : (
          selectedEntries.map(({ product: p, variant: v, quantity }) => {
            const avail = getProductAvailableQty(p);
            const unitPrice = Number(v.discountPrice ?? v.sellingPrice);
            const thumb = resolveMediaUrl(p.images?.[0]?.url);
            return (
              <View key={v.id} style={styles.previewItemRow}>
                <View style={styles.previewThumbWrap}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.thumbImg} resizeMode="cover" />
                  ) : (
                    <Ionicons name="gift-outline" size={15} color={COLORS.navy700} />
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
                <TouchableOpacity onPress={() => onRemoveEntry(v.id)} style={{ padding: 4 }}>
                  <Ionicons name="close" size={15} color={COLORS.slate500} />
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </View>

      {/* Transparent Pricing Summary */}
      <View style={styles.pricingBox}>
        <View style={styles.pricingRow}>
          <Text style={styles.pricingLabel}>Combined Items ({totalQty} items)</Text>
          <Text style={styles.pricingVal}>₹{selectedTotal}</Text>
        </View>
        <View style={styles.pricingRow}>
          <Text style={styles.pricingLabel}>Decoration Setup Tier ({tierObj.priceTag})</Text>
          <Text style={styles.pricingMutedVal}>Confirmed by team</Text>
        </View>
        <View style={styles.pricingDivider} />
        <View style={styles.pricingRow}>
          <Text style={styles.pricingTotalLabel}>Items Checkout Subtotal</Text>
          <Text style={styles.pricingTotalVal}>₹{selectedTotal}</Text>
        </View>
      </View>

      {errorText ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={COLORS.rose700} />
          <Text style={styles.errorText}>{errorText}</Text>
        </View>
      ) : null}

      <View style={styles.ctaRow}>
        <TouchableOpacity activeOpacity={0.88} onPress={onWhatsAppQuote} style={styles.waBtn}>
          <Ionicons name="logo-whatsapp" size={16} color={COLORS.white} />
          <Text style={styles.waBtnText}>Confirm Setup Quote on WhatsApp</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.88}
          onPress={onBookSetup}
          style={[styles.bookBtn, selectedEntries.length === 0 && { opacity: 0.85 }]}
        >
          <Text style={styles.bookBtnText}>
            {selectedEntries.length === 0
              ? 'Select Items Above to Checkout →'
              : `Book Setup & Add Items (${totalQty} · ₹${selectedTotal}) →`}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    backgroundColor: COLORS.navy900,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    gap: 8,
  },
  heroPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(234, 179, 8, 0.18)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.38)',
  },
  heroPillText: {
    color: COLORS.gold400,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroTitle: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 23,
  },
  heroDesc: {
    color: COLORS.navy100,
    fontSize: 12,
    lineHeight: 17,
  },
  heroBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  heroPrimaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.gold500,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  heroPrimaryPillText: {
    color: COLORS.navy950,
    fontSize: 12,
    fontWeight: '900',
  },
  heroSampleLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.navy800,
    borderWidth: 1,
    borderColor: COLORS.navy700,
  },
  heroSampleText: {
    color: COLORS.gold400,
    fontSize: 12,
    fontWeight: '800',
  },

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

  stepOneCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 12,
  },
  stepOneHeader: {
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  stepOneTitle: {
    color: COLORS.navy900,
    fontSize: 15,
    fontWeight: '800',
  },
  stepOneSub: {
    color: COLORS.slate500,
    fontSize: 11,
    marginTop: 2,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: COLORS.rose50,
    borderWidth: 1,
    borderColor: COLORS.rose700,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    flex: 1,
    color: COLORS.rose700,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    color: COLORS.navy900,
    fontSize: 12,
    fontWeight: '800',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  choiceChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  choiceChipActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.navy900,
  },
  choiceChipText: {
    color: COLORS.navy900,
    fontSize: 11,
    fontWeight: '700',
  },
  choiceChipTextActive: {
    color: COLORS.gold400,
    fontWeight: '800',
  },
  input: {
    backgroundColor: COLORS.cream,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.navy900,
  },
  quickPickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  miniPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.slate100,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  miniPillActive: {
    backgroundColor: COLORS.gold100,
    borderColor: COLORS.gold500,
  },
  miniPillText: {
    color: COLORS.slate700,
    fontSize: 10,
    fontWeight: '700',
  },
  miniPillTextActive: {
    color: COLORS.navy950,
    fontWeight: '900',
  },
  dateTimeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  dateTimeCol: {
    flex: 1,
    minWidth: 150,
    gap: 6,
  },
  arrivalBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.emerald50,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: COLORS.emerald700,
  },
  arrivalText: {
    flex: 1,
    color: COLORS.emerald700,
    fontSize: 12,
    fontWeight: '800',
  },
  tierList: {
    gap: 8,
  },
  tierCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 12,
    padding: 11,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  tierCardActive: {
    backgroundColor: COLORS.gold50,
    borderColor: COLORS.gold500,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: COLORS.slate400,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  radioOuterActive: {
    borderColor: COLORS.navy900,
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.navy900,
  },
  tierTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  tierName: {
    flex: 1,
    color: COLORS.navy900,
    fontSize: 12,
    fontWeight: '800',
  },
  tierNameActive: {
    color: COLORS.navy950,
  },
  tierBadge: {
    backgroundColor: COLORS.white,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  tierBadgeActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.navy900,
  },
  tierBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.slate700,
  },
  tierBadgeTextActive: {
    color: COLORS.gold400,
  },
  tierFeeNote: {
    color: COLORS.slate500,
    fontSize: 11,
    marginTop: 3,
    lineHeight: 15,
  },

  stepTwoFooter: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate100,
    gap: 10,
  },
  previewCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.white,
    overflow: 'hidden',
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  previewHeaderTitle: {
    flex: 1,
    color: COLORS.gold400,
    fontSize: 12,
    fontWeight: '800',
  },
  previewClear: {
    color: COLORS.rose50,
    fontSize: 11,
    fontWeight: '800',
  },
  previewScheduleBody: {
    backgroundColor: COLORS.gold50,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 2,
  },
  previewScheduleLine: {
    fontSize: 12,
    color: COLORS.navy900,
  },
  previewBold: {
    fontWeight: '900',
    color: COLORS.navy900,
  },
  previewScheduleSub: {
    fontSize: 11,
    color: COLORS.slate700,
  },
  emptyItemsNote: {
    padding: 12,
    backgroundColor: COLORS.cream,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
  },
  emptyItemsText: {
    fontSize: 11,
    color: COLORS.slate700,
    lineHeight: 16,
  },
  previewItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
    backgroundColor: COLORS.white,
  },
  previewThumbWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: { width: '100%', height: '100%' },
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
  miniStepVal: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.navy900,
    minWidth: 16,
    textAlign: 'center',
  },

  pricingBox: {
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 5,
  },
  pricingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pricingLabel: { fontSize: 12, color: COLORS.slate700 },
  pricingVal: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  pricingMutedVal: { fontSize: 11, fontWeight: '700', color: COLORS.slate500 },
  pricingDivider: { height: 1, backgroundColor: COLORS.slate200, marginVertical: 2 },
  pricingTotalLabel: { fontSize: 13, fontWeight: '900', color: COLORS.navy900 },
  pricingTotalVal: { fontSize: 17, fontWeight: '900', color: COLORS.navy900 },

  ctaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  waBtn: {
    flexGrow: 1,
    minWidth: 200,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.emerald700,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  waBtnText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '800',
  },
  bookBtn: {
    flexGrow: 1,
    minWidth: 210,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bookBtnText: {
    color: COLORS.gold400,
    fontSize: 13,
    fontWeight: '800',
  },
});
