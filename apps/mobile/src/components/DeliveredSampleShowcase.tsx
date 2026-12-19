import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  type ImageSourcePropType,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mobileApiFetch, resolveMediaUrl } from '../lib/api';
import { DELIVERED_SAMPLE_IMAGES } from '../lib/banners';
import { COLORS } from '../theme/colors';

export interface DeliveredSampleItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  mediaType: 'IMAGE' | 'VIDEO';
  mediaUrl: string | null;
  localSource?: ImageSourcePropType;
  thumbnailUrl?: string | null;
  instagramUrl?: string | null;
  turnaround: string;
  estimatedPrice?: string | null;
  highlights: string[];
  suggestedNote: string;
  isUploaded?: boolean;
}

interface ApiSampleRow {
  id: string;
  title: string;
  category: string;
  subtitle: string;
  mediaType: 'IMAGE' | 'VIDEO';
  mediaUrl: string;
  thumbnailUrl: string | null;
  instagramUrl: string | null;
  turnaround: string;
  estimatedPrice: string | null;
}

const BUILTIN_DELIVERED_SAMPLES: DeliveredSampleItem[] = [
  {
    id: 'delivered-navy-gold-hamper',
    category: 'Hampers',
    title: 'Signature Navy & Gold Celebration Hamper',
    subtitle:
      'Rigid keepsake box with scented candle, velvet pouch, mini photo frame & custom satin ribbon wrap delivered across Nanded.',
    mediaType: 'IMAGE',
    mediaUrl: null,
    localSource: DELIVERED_SAMPLE_IMAGES.customHamper,
    turnaround: '1-Day Nanded Express',
    estimatedPrice: 'Est. ₹1,299 – ₹2,499',
    highlights: ['Rigid navy-gold box', 'Custom greeting card', 'Shatter-safe packing'],
    suggestedNote:
      'Delivered Sample Reference: Signature Navy & Gold Celebration Hamper with custom photo frame & card.',
  },
  {
    id: 'delivered-resin-keepsake',
    category: 'Resin Art',
    title: 'Preserved Flower Epoxy Resin Coaster & Keychain Set',
    subtitle:
      'Hand-poured navy & 24k gold-flake epoxy resin coaster, monogram keychain & frame crafted in-house.',
    mediaType: 'IMAGE',
    mediaUrl: null,
    localSource: DELIVERED_SAMPLE_IMAGES.resinArt,
    turnaround: 'Pre-Book · Ready in 1 Day',
    estimatedPrice: 'Est. ₹799 – ₹1,499',
    highlights: ['Real dried flowers', 'Custom initials & gold foil', 'High-gloss UV finish'],
    suggestedNote:
      'Delivered Sample Reference: Navy & gold-flake epoxy resin keepsake set with photo & initials.',
  },
  {
    id: 'delivered-handmade-card',
    category: 'Greeting Cards',
    title: 'Handmade Explosion Box & Brass Wax-Seal Card',
    subtitle:
      'Multi-flap navy-cream photo explosion box with layered handwritten message card & satin bow closure.',
    mediaType: 'IMAGE',
    mediaUrl: null,
    localSource: DELIVERED_SAMPLE_IMAGES.handmadeCard,
    turnaround: '1-Day Express Crafting',
    estimatedPrice: 'Est. ₹599 – ₹1,199',
    highlights: ['Printed personal photos', 'Handwritten wishes', 'Luxury wax-seal finish'],
    suggestedNote:
      'Delivered Sample Reference: Handmade explosion box + scrapbook greeting card with personal photos.',
  },
  {
    id: 'delivered-surprise-combo',
    category: 'Surprise & Event',
    title: 'Complete Surprise Gift Combo (Teddy, Watch & Perfume)',
    subtitle:
      'Coordinated midnight-blue ribbon boxes styled for anniversaries, birthdays & surprise midnight deliveries.',
    mediaType: 'IMAGE',
    mediaUrl: null,
    localSource: DELIVERED_SAMPLE_IMAGES.surpriseGifts,
    turnaround: 'Scheduled Surprise Delivery',
    estimatedPrice: 'Est. ₹1,899 – ₹3,499',
    highlights: ['Multi-gift coordination', 'Silk ribbon wrapping', 'Live WhatsApp dispatch tracking'],
    suggestedNote:
      'Delivered Sample Reference: Complete surprise gift combo (watch + teddy + perfume) with custom ribbon packing.',
  },
  {
    id: 'delivered-wedding-potli',
    category: 'Hampers',
    title: 'Wedding & Festive Potli Tray Return Hamper',
    subtitle:
      'Embroidered brocade potlis, dry-fruit jars & floral decor arranged for weddings and family celebrations.',
    mediaType: 'IMAGE',
    mediaUrl: null,
    localSource: DELIVERED_SAMPLE_IMAGES.weddingHamper,
    turnaround: 'Bulk & Single Orders',
    estimatedPrice: 'Est. ₹699 / hamper',
    highlights: ['Bulk event pricing', 'Custom potli colours', 'Diya & floral accents'],
    suggestedNote:
      'Delivered Sample Reference: Wedding / festive return gift hamper with potli bags and dry-fruit jars.',
  },
  {
    id: 'delivered-party-arch',
    category: 'Party Decoration',
    title: 'Birthday & Anniversary Fairy-Light Balloon Setup',
    subtitle:
      '3–4 hour pre-event room & venue installation with balloon arch, fairy lights and personalised topper.',
    mediaType: 'IMAGE',
    mediaUrl: null,
    localSource: DELIVERED_SAMPLE_IMAGES.partySetup,
    turnaround: 'Setup 3–4 Hours Before Event',
    estimatedPrice: 'Starting ~₹499 – ₹2,499',
    highlights: ['Navy, gold & pearl balloons', 'Warm fairy-light curtain', 'On-site installation'],
    suggestedNote:
      'Delivered Sample Reference: Fairy-light balloon arch party decoration + hamper add-on.',
  },
];

interface SampleMediaViewProps {
  sample: DeliveredSampleItem;
  aspectRatio?: number;
  maxHeight?: number;
  onPressImage?: () => void;
}

function SampleMediaView({
  sample,
  aspectRatio = 16 / 10,
  maxHeight,
  onPressImage,
}: SampleMediaViewProps) {
  const posterUri = sample.thumbnailUrl ? resolveMediaUrl(sample.thumbnailUrl) ?? sample.thumbnailUrl : undefined;

  if (sample.mediaType === 'VIDEO' && sample.mediaUrl) {
    if (Platform.OS === 'web') {
      return (
        <View style={[styles.mediaBox, { aspectRatio, maxHeight }]}>
          {React.createElement('video', {
            key: sample.id,
            src: sample.mediaUrl,
            poster: posterUri,
            controls: true,
            playsInline: true,
            preload: 'metadata',
            style: {
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              backgroundColor: '#071327',
              display: 'block',
            },
          })}
        </View>
      );
    }

    return (
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => void Linking.openURL(sample.mediaUrl!)}
        style={[styles.mediaBox, { aspectRatio, maxHeight }]}
      >
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={styles.mediaFill} resizeMode="cover" />
        ) : (
          <View style={[styles.mediaFill, styles.videoFallbackBg]} />
        )}
        <View style={styles.videoPlayOverlay}>
          <View style={styles.playCircle}>
            <Ionicons name="play" size={26} color={COLORS.navy950} />
          </View>
          <Text style={styles.playLabel}>Tap to Play Sample Video</Text>
        </View>
      </TouchableOpacity>
    );
  }

  const imageSource: ImageSourcePropType | undefined = sample.localSource
    ? sample.localSource
    : sample.mediaUrl
      ? { uri: sample.mediaUrl }
      : undefined;

  if (!imageSource) return null;

  return (
    <TouchableOpacity
      activeOpacity={onPressImage ? 0.88 : 1}
      disabled={!onPressImage}
      onPress={onPressImage}
      style={[styles.mediaBox, { aspectRatio, maxHeight }]}
    >
      <Image source={imageSource} style={styles.mediaFill} resizeMode="cover" />
      {onPressImage ? (
        <View style={styles.zoomBadge}>
          <Ionicons name="expand-outline" size={12} color={COLORS.white} />
          <Text style={styles.zoomBadgeText}>Tap to Zoom</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

interface DeliveredSampleShowcaseProps {
  refreshSignal?: number;
  initialCategory?: string;
  onUseSampleForQuote: (sample: DeliveredSampleItem) => void;
  onBuildComboFromSample: () => void;
}

export function DeliveredSampleShowcase({
  refreshSignal = 0,
  initialCategory = 'All',
  onUseSampleForQuote,
  onBuildComboFromSample,
}: DeliveredSampleShowcaseProps) {
  const [uploadedSamples, setUploadedSamples] = useState<DeliveredSampleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [lightboxItem, setLightboxItem] = useState<DeliveredSampleItem | null>(null);

  useEffect(() => {
    setSelectedCategory(initialCategory);
    setSpotlightIndex(0);
  }, [initialCategory]);

  const loadSamples = useCallback(async () => {
    setLoading(true);
    try {
      const res = await mobileApiFetch<ApiSampleRow[]>('/storefront/samples');
      if (res.success && Array.isArray(res.data)) {
        const mapped: DeliveredSampleItem[] = res.data.map((row) => ({
          id: row.id,
          category: row.category,
          title: row.title,
          subtitle: row.subtitle,
          mediaType: row.mediaType,
          mediaUrl: resolveMediaUrl(row.mediaUrl) ?? row.mediaUrl,
          thumbnailUrl: row.thumbnailUrl
            ? resolveMediaUrl(row.thumbnailUrl) ?? row.thumbnailUrl
            : null,
          instagramUrl: row.instagramUrl,
          turnaround: row.turnaround,
          estimatedPrice: row.estimatedPrice,
          highlights: [
            row.estimatedPrice ? `Estimate: ${row.estimatedPrice}` : 'Real delivered order packing',
            row.turnaround,
            row.mediaType === 'VIDEO' ? 'Shop delivery video' : 'Real shop delivery photo',
          ],
          suggestedNote: `Delivered Sample Reference: "${row.title}" (${row.category}). ${row.subtitle}`,
          isUploaded: true,
        }));
        setUploadedSamples(mapped);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSamples();
  }, [loadSamples, refreshSignal]);

  const allSamples = useMemo(
    () => [...uploadedSamples, ...BUILTIN_DELIVERED_SAMPLES],
    [uploadedSamples],
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(allSamples.map((s) => s.category)))],
    [allSamples],
  );

  const visibleSamples =
    selectedCategory === 'All'
      ? allSamples
      : allSamples.filter((item) => item.category === selectedCategory);

  const spotlightPool = visibleSamples.length > 0 ? visibleSamples : allSamples;
  const spotlight = spotlightPool[spotlightIndex % spotlightPool.length]!;

  return (
    <View style={styles.root}>
      {/* Featured Delivered Lookbook Card */}
      <View style={styles.spotlightCard}>
        <View style={styles.spotlightTopRow}>
          <View style={styles.spotlightBadge}>
            <Text style={styles.spotlightBadgeText}>
              {spotlight.mediaType === 'VIDEO' ? 'DELIVERED VIDEO' : 'DELIVERED SAMPLE'} ·{' '}
              {(spotlightIndex % spotlightPool.length) + 1}/{spotlightPool.length}
            </Text>
          </View>
          <View style={styles.turnaroundBadge}>
            <Text style={styles.turnaroundBadgeText}>{spotlight.turnaround}</Text>
          </View>
        </View>

        <SampleMediaView
          sample={spotlight}
          aspectRatio={16 / 10}
          onPressImage={() => setLightboxItem(spotlight)}
        />

        <View style={styles.dotsBar}>
          {spotlightPool.map((s, idx) => (
            <TouchableOpacity
              key={s.id}
              onPress={() => setSpotlightIndex(idx)}
              style={[
                styles.dotSegment,
                idx === spotlightIndex % spotlightPool.length && styles.dotSegmentActive,
              ]}
            />
          ))}
        </View>

        <View style={styles.spotlightBody}>
          <View style={styles.spotlightHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.spotlightCategory}>{spotlight.category.toUpperCase()}</Text>
              <Text style={styles.spotlightTitle}>{spotlight.title}</Text>
            </View>
            <View style={styles.navBtnsRow}>
              <TouchableOpacity
                onPress={() =>
                  setSpotlightIndex((p) => (p - 1 + spotlightPool.length) % spotlightPool.length)
                }
                style={styles.navBtn}
              >
                <Ionicons name="chevron-back" size={16} color={COLORS.white} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setSpotlightIndex((p) => (p + 1) % spotlightPool.length)}
                style={styles.navBtn}
              >
                <Ionicons name="chevron-forward" size={16} color={COLORS.white} />
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.spotlightSub}>{spotlight.subtitle}</Text>

          {spotlight.estimatedPrice ? (
            <Text style={styles.spotlightPrice}>Typical Budget: {spotlight.estimatedPrice}</Text>
          ) : null}

          <View style={styles.highlightsWrap}>
            {spotlight.highlights.map((h) => (
              <View key={h} style={styles.highlightRow}>
                <Text style={styles.highlightCheck}>✓</Text>
                <Text style={styles.highlightText}>{h}</Text>
              </View>
            ))}
          </View>

          <View style={styles.spotlightActions}>
            <TouchableOpacity
              onPress={() => onUseSampleForQuote(spotlight)}
              style={styles.quoteGoldBtn}
            >
              <Text style={styles.quoteGoldBtnText}>Request Quote Like This →</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onBuildComboFromSample} style={styles.combineOutlineBtn}>
              <Text style={styles.combineOutlineBtnText}>Or Combine Ready Gifts Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Filterable Delivered Gallery */}
      <View style={styles.galleryCard}>
        <View style={styles.galleryHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.galleryTitle}>
              Delivered Hamper Photos &amp; Videos ({allSamples.length})
            </Text>
            <Text style={styles.gallerySub}>
              Browse real hampers we have crafted &amp; delivered. Tap any photo/video to inspect
              packing or request a similar hamper.
            </Text>
          </View>
          <TouchableOpacity onPress={() => void loadSamples()} style={styles.refreshBtn}>
            <Ionicons name="refresh" size={14} color={COLORS.navy900} />
          </TouchableOpacity>
        </View>

        {uploadedSamples.length === 0 ? (
          <View style={styles.infoNote}>
            <Ionicons name="videocam-outline" size={16} color={COLORS.navy900} />
            <Text style={styles.infoNoteText}>
              Admin uploads appear here live! Store owner can upload real delivered hamper photos &amp;
              MP4 videos in Admin → Custom Quotes → Upload Sample Photos &amp; Videos.
            </Text>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => {
                  setSelectedCategory(cat);
                  setSpotlightIndex(0);
                }}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading && uploadedSamples.length === 0 ? (
          <ActivityIndicator color={COLORS.navy900} style={{ marginVertical: 12 }} />
        ) : null}

        <View style={styles.cardsGrid}>
          {visibleSamples.map((sample) => (
            <View key={sample.id} style={styles.sampleCard}>
              <View style={{ position: 'relative' }}>
                <SampleMediaView
                  sample={sample}
                  aspectRatio={4 / 3}
                  onPressImage={() => setLightboxItem(sample)}
                />
                <View style={styles.cardCatBadge}>
                  <Text style={styles.cardCatBadgeText}>
                    {sample.mediaType === 'VIDEO' ? `VIDEO · ${sample.category}` : sample.category}
                  </Text>
                </View>
              </View>

              <View style={styles.sampleCardBody}>
                <View style={styles.cardMetaRow}>
                  <Text style={styles.cardTurnaround}>{sample.turnaround}</Text>
                  {sample.estimatedPrice ? (
                    <Text style={styles.cardPrice}>{sample.estimatedPrice}</Text>
                  ) : null}
                </View>
                <Text style={styles.sampleCardTitle}>{sample.title}</Text>
                <Text style={styles.sampleCardSub}>{sample.subtitle}</Text>

                <TouchableOpacity
                  onPress={() => onUseSampleForQuote(sample)}
                  style={styles.cardQuoteBtn}
                >
                  <Text style={styles.cardQuoteBtnText}>Use as Reference &amp; Get Quote →</Text>
                </TouchableOpacity>

                {sample.instagramUrl ? (
                  <TouchableOpacity
                    onPress={() => void Linking.openURL(sample.instagramUrl!)}
                    style={styles.instaBtn}
                  >
                    <Ionicons name="logo-instagram" size={14} color={COLORS.navy900} />
                    <Text style={styles.instaBtnText}>Watch Reel on Instagram →</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* Lightbox Modal for Photo / Video Zoom */}
      <Modal
        visible={Boolean(lightboxItem)}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {lightboxItem ? (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalCat}>{lightboxItem.category}</Text>
                  <TouchableOpacity
                    onPress={() => setLightboxItem(null)}
                    style={styles.modalCloseBtn}
                  >
                    <Text style={styles.modalCloseText}>Close ✕</Text>
                  </TouchableOpacity>
                </View>
                <SampleMediaView sample={lightboxItem} aspectRatio={4 / 3} maxHeight={380} />
                <View style={styles.modalBody}>
                  <Text style={styles.modalTitle}>{lightboxItem.title}</Text>
                  <Text style={styles.modalSub}>{lightboxItem.subtitle}</Text>
                  <TouchableOpacity
                    onPress={() => {
                      const chosen = lightboxItem;
                      setLightboxItem(null);
                      onUseSampleForQuote(chosen);
                    }}
                    style={styles.modalActionBtn}
                  >
                    <Text style={styles.modalActionText}>Request Estimate Like This →</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 14 },
  spotlightCard: {
    backgroundColor: COLORS.navy950,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  spotlightTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.navy900,
    gap: 8,
  },
  spotlightBadge: {
    backgroundColor: COLORS.gold500,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  spotlightBadgeText: { color: COLORS.navy950, fontSize: 10, fontWeight: '900' },
  turnaroundBadge: {
    backgroundColor: COLORS.navy800,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  turnaroundBadgeText: { color: COLORS.gold400, fontSize: 10, fontWeight: '700' },
  mediaBox: {
    width: '100%',
    backgroundColor: COLORS.navy900,
    overflow: 'hidden',
    position: 'relative',
  },
  mediaFill: { width: '100%', height: '100%' },
  videoFallbackBg: { backgroundColor: COLORS.navy900 },
  videoPlayOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(7, 19, 39, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  playCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playLabel: { color: COLORS.white, fontSize: 12, fontWeight: '800' },
  zoomBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(7, 19, 39, 0.8)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  zoomBadgeText: { color: COLORS.white, fontSize: 10, fontWeight: '700' },
  dotsBar: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  dotSegment: {
    flex: 1,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  dotSegmentActive: { backgroundColor: COLORS.gold400 },
  spotlightBody: { padding: 14, gap: 10 },
  spotlightHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  spotlightCategory: { color: COLORS.gold400, fontSize: 10, fontWeight: '800' },
  spotlightTitle: { color: COLORS.white, fontSize: 16, fontWeight: '800', marginTop: 2 },
  navBtnsRow: { flexDirection: 'row', gap: 6 },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.navy800,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightSub: { color: COLORS.navy100, fontSize: 12, lineHeight: 17 },
  spotlightPrice: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },
  highlightsWrap: { gap: 4 },
  highlightRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  highlightCheck: { color: COLORS.gold400, fontSize: 12, fontWeight: '900' },
  highlightText: { color: COLORS.white, fontSize: 12 },
  spotlightActions: { gap: 8, marginTop: 4 },
  quoteGoldBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  quoteGoldBtnText: { color: COLORS.navy950, fontSize: 13, fontWeight: '900' },
  combineOutlineBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  combineOutlineBtnText: { color: COLORS.white, fontSize: 12, fontWeight: '700' },
  galleryCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  galleryHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  galleryTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  gallerySub: { fontSize: 12, color: COLORS.slate500, marginTop: 2, lineHeight: 17 },
  refreshBtn: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 8,
    padding: 7,
    backgroundColor: COLORS.cream,
  },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.gold50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  infoNoteText: { flex: 1, fontSize: 11, color: COLORS.navy900, lineHeight: 16 },
  catChip: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 999,
    backgroundColor: COLORS.cream,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 6,
  },
  catChipActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  catChipText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  catChipTextActive: { color: COLORS.gold400 },
  cardsGrid: { gap: 12 },
  sampleCard: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.navy100,
    backgroundColor: COLORS.white,
  },
  cardCatBadge: {
    position: 'absolute',
    left: 10,
    top: 10,
    backgroundColor: 'rgba(10, 26, 54, 0.9)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  cardCatBadgeText: { color: COLORS.gold400, fontSize: 10, fontWeight: '800' },
  sampleCardBody: { padding: 12, gap: 6 },
  cardMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTurnaround: { fontSize: 11, fontWeight: '700', color: COLORS.gold700 },
  cardPrice: { fontSize: 11, fontWeight: '800', color: COLORS.navy900 },
  sampleCardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.navy900 },
  sampleCardSub: { fontSize: 12, color: COLORS.slate500, lineHeight: 17 },
  cardQuoteBtn: {
    marginTop: 4,
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cardQuoteBtnText: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },
  instaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    borderRadius: 9,
    paddingVertical: 8,
  },
  instaBtnText: { color: COLORS.navy900, fontSize: 11, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 39, 0.86)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 580,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.navy900,
  },
  modalCat: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },
  modalCloseBtn: {
    backgroundColor: COLORS.navy800,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  modalCloseText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  modalBody: { padding: 14, gap: 8 },
  modalTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  modalSub: { fontSize: 12, color: COLORS.slate500, lineHeight: 17 },
  modalActionBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
  modalActionText: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },
});
