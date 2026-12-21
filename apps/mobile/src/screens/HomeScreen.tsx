import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AiGiftStudioSection } from '../components/AiGiftStudioSection';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import { DELIVERED_SAMPLE_IMAGES, DEPARTMENT_IMAGES, HERO_BANNER_IMAGES } from '../lib/banners';
import type { CustomerTabParamList, RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';
import {
  getProductAvailableQty,
  type MobileCategory,
  type MobileProduct,
} from '../types/catalog';

type Props = CompositeScreenProps<
  BottomTabScreenProps<CustomerTabParamList, 'HomeTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const HERO_SLIDES = [
  {
    badge: 'MEGA GIFT SALE · UP TO 25% OFF',
    title: 'Festive & Surprise Gift Sale',
    subtitle: 'Luxury hampers, crystal keepsakes, watches & perfumes delivered in 1 day.',
    ctaLabel: 'Grab Sale Deals',
    target: 'shop' as const,
    image: HERO_BANNER_IMAGES.megaSale,
  },
  {
    badge: 'CUSTOM PHOTO QUOTE · FREE ESTIMATE',
    title: 'Upload Any Gift Photo or Reel',
    subtitle:
      'Share a photo of the hamper or gift you like — we craft it & send your price estimate.',
    ctaLabel: 'Get Photo Quote',
    target: 'quote' as const,
    image: DELIVERED_SAMPLE_IMAGES.resinArt,
  },
  {
    badge: '1-DAY EXPRESS · NANDED',
    title: 'Custom Gift Hampers & Resin Art',
    subtitle: 'Combine multiple gifts, upload Instagram/photo inspiration & pre-book 1-day dispatch.',
    ctaLabel: 'Build Custom Hamper',
    target: 'hamper' as const,
    image: HERO_BANNER_IMAGES.customHamper,
  },
  {
    badge: '3–4 HR VENUE SETUP · NANDED',
    title: 'Birthday & Event Party Decoration',
    subtitle: 'Our team arrives 3–4 hours prior to set up balloons, lights & backdrop curtains.',
    ctaLabel: 'Book Event Setup',
    target: 'party' as const,
    image: HERO_BANNER_IMAGES.partySetup,
  },
  {
    badge: 'SURPRISE SPECIALISTS',
    title: 'Surprise Gifts Delivered Right on Time',
    subtitle: 'Curated surprises with handwritten notes & instant WhatsApp/SMS tracking.',
    ctaLabel: 'Explore Gifts',
    target: 'shop' as const,
    image: HERO_BANNER_IMAGES.surpriseGifts,
  },
] as const;

const SALE_DEALS = [
  { tag: 'FLASH SALE', text: 'Up to 25% OFF on Luxury Hampers & Perfumes', target: 'shop' as const },
  {
    tag: 'PHOTO QUOTE',
    text: 'Share a photo or Reel you like & get a custom gift estimate fast',
    target: 'quote' as const,
  },
  { tag: 'COMBO OFFER', text: 'Flat ₹49 Hamper Wrap + Greeting Card on Combos', target: 'hamper' as const },
  { tag: 'FREE DELIVERY', text: '1-Day Nanded Dispatch & Free Delivery Above ₹999', target: 'shop' as const },
  { tag: 'PARTY SPECIAL', text: '3–4 Hr Venue Balloon Setup Starting ~₹499', target: 'party' as const },
] as const;

const FOCUSED_SLUGS = new Set([
  'wedding-culture-traditions',
  'bulk-orders-corporate-gifting',
  'mr-doctor-gifting',
]);

export function HomeScreen({ navigation }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const appliedCouponCode = useMobileCartStore((s) => s.appliedCouponCode);
  const setSpinModalOpen = useMobileCartStore((s) => s.setSpinModalOpen);
  const [activeHero, setActiveHero] = useState(0);
  const [activeSale, setActiveSale] = useState(0);
  const [categories, setCategories] = useState<MobileCategory[]>([]);
  const [products, setProducts] = useState<MobileProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setConnectionError(null);
    try {
      const [catRes, prodRes] = await Promise.all([
        mobileApiFetch<MobileCategory[]>('/catalog/categories'),
        mobileApiFetch<MobileProduct[]>('/catalog/products?status=ACTIVE&limit=16'),
      ]);
      if (catRes.success && catRes.data) setCategories(catRes.data);
      if (prodRes.success && prodRes.data) setProducts(prodRes.data);
      if (!catRes.success && !prodRes.success) {
        setConnectionError(formatApiError(prodRes.error ?? catRes.error, 'Backend unreachable.'));
      }
    } catch {
      setConnectionError('Unable to reach backend API.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const heroTimer = setInterval(() => {
      setActiveHero((p) => (p + 1) % HERO_SLIDES.length);
    }, 7500);
    return () => clearInterval(heroTimer);
  }, []);

  useEffect(() => {
    const saleTimer = setInterval(() => {
      setActiveSale((p) => (p + 1) % SALE_DEALS.length);
    }, 6000);
    return () => clearInterval(saleTimer);
  }, []);

  const slide = HERO_SLIDES[activeHero] ?? HERO_SLIDES[0];
  const sale = SALE_DEALS[activeSale] ?? SALE_DEALS[0];

  const mainCategories = categories
    .filter((c) => !c.parentId && c.description !== 'Occasion-Based Collection' && c.slug !== 'test')
    .sort((a, b) => (FOCUSED_SLUGS.has(b.slug) ? 1 : 0) - (FOCUSED_SLUGS.has(a.slug) ? 1 : 0));

  const occasionCollections = categories.filter(
    (c) => !c.parentId && c.description === 'Occasion-Based Collection',
  );

  const subCountMap = new Map<string, number>();
  for (const c of categories) {
    if (c.parentId) subCountMap.set(c.parentId, (subCountMap.get(c.parentId) ?? 0) + 1);
  }

  const stockedProducts = products.filter((p) => getProductAvailableQty(p) > 0);
  const displayProducts = stockedProducts.length > 0 ? stockedProducts : products;

  function openAction(target: 'shop' | 'hamper' | 'party' | 'samples' | 'quote') {
    if (target === 'shop') {
      navigation.navigate('ShopTab', undefined);
    } else if (target === 'hamper') {
      navigation.navigate('CustomTab', { initialMode: 'hamper' });
    } else if (target === 'quote') {
      navigation.navigate('CustomTab', { initialMode: 'quote' });
    } else if (target === 'samples') {
      navigation.navigate('CustomTab', { initialMode: 'samples' });
    } else {
      navigation.navigate('CustomTab', { initialMode: 'party' });
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoBadgeText}>GS</Text>
          </View>
          <View>
            <Text style={styles.brandTitle}>
              GiftSolution<Text style={styles.brandAccent}>Online</Text>
            </Text>
            <Text style={styles.brandSubtitle}>Nanded Flagship · 1-Day Delivery</Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => navigation.navigate('Wishlist')}
            style={styles.iconBtn}
            accessibilityLabel="Wishlist"
          >
            <Ionicons name="heart" size={18} color={COLORS.gold400} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate(user ? 'Orders' : 'Auth', undefined)}
            style={styles.userPill}
          >
            <Text style={styles.userPillText}>
              {user ? user.fullName.split(' ')[0] : 'Sign In'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadData();
            }}
          />
        }
      >
        {connectionError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorTitle}>Backend Connection Issue</Text>
            <Text style={styles.errorSub}>{connectionError}</Text>
            <View style={styles.errorActions}>
              <TouchableOpacity onPress={() => void loadData()} style={styles.retryBtn}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('AccountTab')}
                style={styles.settingsBtn}
              >
                <Text style={styles.settingsText}>Server URL Settings</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        <View style={styles.heroCard}>
          <Image source={slide.image} style={styles.heroBg} resizeMode="cover" />
          <View style={styles.heroOverlay}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>{slide.badge}</Text>
            </View>
            <Text style={styles.heroTitle}>{slide.title}</Text>
            <Text style={styles.heroSubtitle}>{slide.subtitle}</Text>
            <View style={styles.heroCtaRow}>
              <TouchableOpacity onPress={() => openAction(slide.target)} style={styles.heroBtn}>
                <Text style={styles.heroBtnText}>{slide.ctaLabel} →</Text>
              </TouchableOpacity>
              <View style={styles.dotsRow}>
                {HERO_SLIDES.map((s, idx) => (
                  <TouchableOpacity
                    key={s.badge}
                    onPress={() => setActiveHero(idx)}
                    style={[styles.dot, idx === activeHero && styles.dotActive]}
                  />
                ))}
              </View>
            </View>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => openAction(sale.target)}
          style={styles.saleStrip}
        >
          <View style={styles.saleTag}>
            <Text style={styles.saleTagText}>{sale.tag}</Text>
          </View>
          <Text style={styles.saleHeadline} numberOfLines={2}>
            {sale.text}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={COLORS.gold400} />
        </TouchableOpacity>

        <View style={styles.quickGrid}>
          <TouchableOpacity onPress={() => openAction('hamper')} style={styles.quickTile}>
            <Ionicons name="gift-outline" size={20} color={COLORS.gold600} />
            <Text style={styles.quickTileTitle}>Custom Hamper</Text>
            <Text style={styles.quickTileSub}>Resin · Photo Upload</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => openAction('party')} style={styles.quickTile}>
            <Ionicons name="sparkles-outline" size={20} color={COLORS.gold600} />
            <Text style={styles.quickTileTitle}>Event Setup</Text>
            <Text style={styles.quickTileSub}>3–4 Hr Venue Team</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate(user ? 'Orders' : 'TrackOrder')}
            style={styles.quickTile}
          >
            <Ionicons
              name={user ? 'receipt-outline' : 'location-outline'}
              size={20}
              color={COLORS.gold600}
            />
            <Text style={styles.quickTileTitle}>{user ? 'My Orders' : 'Track Order'}</Text>
            <Text style={styles.quickTileSub}>
              {user ? 'Status & GST Bills' : 'WhatsApp & SMS Live'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSpinModalOpen(true)}
            style={[styles.quickTile, styles.spinQuickTile]}
          >
            <Ionicons name="gift" size={20} color={COLORS.gold400} />
            <Text style={[styles.quickTileTitle, { color: COLORS.white }]}>Spin &amp; Win</Text>
            <Text style={[styles.quickTileSub, { color: COLORS.gold400 }]}>
              {appliedCouponCode ? appliedCouponCode : 'Win Coupon'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Attractive Photo Quotes Spotlight */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => openAction('quote')}
          style={styles.photoQuoteCard}
        >
          <View style={styles.photoQuoteIconBox}>
            <Ionicons name="camera" size={20} color={COLORS.navy950} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text style={styles.photoQuoteEyebrow}>PHOTO QUOTES · FREE CUSTOM ESTIMATE</Text>
            <Text style={styles.photoQuoteTitle}>Share Any Gift Photo or Instagram Reel</Text>
            <Text style={styles.photoQuoteDesc}>
              Upload a screenshot or video of a hamper you love — our designers craft it to match &amp; send your price estimate on WhatsApp.
            </Text>
            <View style={styles.photoQuoteCtaRow}>
              <View style={styles.photoQuoteBtn}>
                <Text style={styles.photoQuoteBtnText}>Upload Photo &amp; Get Quote →</Text>
              </View>
            </View>
          </View>
        </TouchableOpacity>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.eyebrow}>IN STOCK &amp; READY TO SHIP</Text>
            <Text style={styles.sectionTitle}>Popular Gifts &amp; Combos</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('ShopTab', undefined)}>
            <Text style={styles.linkText}>View All →</Text>
          </TouchableOpacity>
        </View>

        {loading && displayProducts.length === 0 ? (
          <ActivityIndicator color={COLORS.navy900} style={{ marginVertical: 20 }} />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalList}>
            {displayProducts.slice(0, 6).map((p) => {
              const v = p.variants?.[0];
              if (!v) return null;
              const price = Number(v.discountPrice ?? v.sellingPrice);
              const mrp = Number(v.mrp);
              const discountPct = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
              const imgUri = resolveMediaUrl(p.images?.[0]?.url);
              return (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => navigation.navigate('ProductDetail', { slug: p.slug })}
                  style={styles.productCard}
                >
                  <View style={styles.productImgWrap}>
                    {imgUri ? (
                      <Image source={{ uri: imgUri }} style={styles.productImg} resizeMode="cover" />
                    ) : (
                      <Text style={styles.placeholderCat}>{p.category?.name ?? 'Gift'}</Text>
                    )}
                    {discountPct > 0 ? (
                      <View style={styles.discountPill}>
                        <Text style={styles.discountText}>{discountPct}% OFF</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.productCat} numberOfLines={1}>
                    {p.category?.name ?? 'Gifts'}
                  </Text>
                  <Text style={styles.productName} numberOfLines={2}>
                    {p.name}
                  </Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceText}>₹{price}</Text>
                    {mrp > price ? <Text style={styles.mrpText}>₹{mrp}</Text> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        <AiGiftStudioSection
          onOpenProduct={(slug) => navigation.navigate('ProductDetail', { slug })}
          onOpenCart={() => navigation.navigate('CartTab')}
        />

        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => openAction('samples')}
          style={[
            styles.saleStrip,
            {
              marginTop: 12,
              backgroundColor: COLORS.navy950,
              borderColor: COLORS.gold500,
              borderWidth: 1,
            },
          ]}
        >
          <View style={styles.saleTag}>
            <Text style={styles.saleTagText}>DELIVERED WORK</Text>
          </View>
          <Text style={styles.saleHeadline} numberOfLines={2}>
            See real delivered hamper photos &amp; videos for custom gift ideas
          </Text>
          <Ionicons name="chevron-forward" size={16} color={COLORS.gold400} />
        </TouchableOpacity>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.eyebrow}>CULTURE, BULK &amp; COMPLETE STORE</Text>
            <Text style={styles.sectionTitle}>Shop by Department</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('ShopTab', undefined)}>
            <Text style={styles.linkText}>All ({mainCategories.length}) →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.deptGrid}>
          {mainCategories.slice(0, 6).map((cat) => {
            const localImg = DEPARTMENT_IMAGES[cat.slug];
            const remoteImg = resolveMediaUrl(cat.imageUrl);
            const subCount = subCountMap.get(cat.id) ?? 0;
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => navigation.navigate('ShopTab', { categoryId: cat.id })}
                style={styles.deptCard}
              >
                <View style={styles.deptImgBox}>
                  {localImg ? (
                    <Image source={localImg} style={styles.deptImg} resizeMode="cover" />
                  ) : remoteImg ? (
                    <Image source={{ uri: remoteImg }} style={styles.deptImg} resizeMode="cover" />
                  ) : (
                    <View style={styles.deptArtwork}>
                      <Ionicons name="gift" size={26} color={COLORS.gold400} />
                    </View>
                  )}
                  {subCount > 0 ? (
                    <View style={styles.subBadge}>
                      <Text style={styles.subBadgeText}>{subCount} types</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.deptBody}>
                  <Text style={styles.deptName} numberOfLines={2}>
                    {cat.name}
                  </Text>
                  <Text style={styles.deptLink}>Explore →</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {occasionCollections.length > 0 ? (
          <View style={styles.occasionBox}>
            <Text style={styles.occasionEyebrow}>FIND THE PERFECT SURPRISE</Text>
            <Text style={styles.occasionTitle}>Occasion &amp; Recipient Collections</Text>
            <View style={styles.occasionPills}>
              {occasionCollections.map((occ) => (
                <TouchableOpacity
                  key={occ.id}
                  onPress={() => navigation.navigate('ShopTab', { categoryId: occ.id })}
                  style={styles.occasionPill}
                >
                  <Text style={styles.occasionPillText}>{occ.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.navy900 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.navy900,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(234, 179, 8, 0.35)',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.navy950,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBadgeText: { color: COLORS.gold400, fontWeight: '800', fontSize: 14 },
  brandTitle: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  brandAccent: { color: COLORS.gold400 },
  brandSubtitle: { color: COLORS.navy100, fontSize: 11 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    padding: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  userPill: {
    backgroundColor: COLORS.gold500,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  userPillText: { color: COLORS.navy950, fontWeight: '800', fontSize: 12 },
  scroll: { flex: 1, backgroundColor: COLORS.cream },
  scrollContent: { padding: 16, paddingBottom: 32 },
  errorBanner: {
    backgroundColor: COLORS.rose50,
    borderWidth: 1,
    borderColor: COLORS.rose700,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    gap: 6,
  },
  errorTitle: { fontSize: 13, fontWeight: '800', color: COLORS.rose700 },
  errorSub: { fontSize: 11, color: COLORS.slate700 },
  errorActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  retryBtn: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryText: { color: COLORS.gold400, fontSize: 11, fontWeight: '800' },
  settingsBtn: {
    borderWidth: 1,
    borderColor: COLORS.navy900,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  settingsText: { color: COLORS.navy900, fontSize: 11, fontWeight: '700' },
  heroCard: {
    height: 196,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: COLORS.navy950,
    borderWidth: 1,
    borderColor: 'rgba(234,179,8,0.45)',
  },
  heroBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  heroOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: 'rgba(7, 19, 39, 0.68)',
  },
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(234,179,8,0.2)',
    borderColor: COLORS.gold400,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  heroBadgeText: { color: COLORS.gold400, fontSize: 10, fontWeight: '800' },
  heroTitle: { color: COLORS.white, fontSize: 22, fontWeight: '800', marginTop: 6 },
  heroSubtitle: { color: COLORS.slate100, fontSize: 12, lineHeight: 17 },
  heroCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  heroBtn: {
    backgroundColor: COLORS.gold500,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  heroBtnText: { color: COLORS.navy950, fontSize: 12, fontWeight: '800' },
  dotsRow: { flexDirection: 'row', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotActive: { width: 18, backgroundColor: COLORS.gold400 },
  saleStrip: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.navy950,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(234,179,8,0.5)',
  },
  saleTag: {
    backgroundColor: COLORS.gold500,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  saleTagText: { color: COLORS.navy950, fontSize: 10, fontWeight: '900' },
  saleHeadline: { flex: 1, color: COLORS.gold100, fontSize: 12, fontWeight: '600' },
  quickGrid: { flexDirection: 'row', gap: 8, marginTop: 14 },
  quickTile: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  quickTileTitle: { color: COLORS.navy900, fontWeight: '700', fontSize: 12, marginTop: 6 },
  quickTileSub: { color: COLORS.slate500, fontSize: 10, marginTop: 2 },
  spinQuickTile: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.gold500,
  },
  photoQuoteCard: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: COLORS.navy900,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  photoQuoteIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  photoQuoteEyebrow: {
    color: COLORS.gold400,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  photoQuoteTitle: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
  photoQuoteDesc: {
    color: COLORS.slate200,
    fontSize: 11,
    lineHeight: 16,
  },
  photoQuoteCtaRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  photoQuoteBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  photoQuoteBtnText: {
    color: COLORS.navy950,
    fontSize: 11,
    fontWeight: '900',
  },
  offersCard: {
    marginTop: 14,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  offersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  offersTitle: { color: COLORS.navy900, fontSize: 15, fontWeight: '800', marginTop: 1 },
  offersSub: { color: COLORS.slate500, fontSize: 11, marginTop: 2 },
  spinSmallBtn: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  spinSmallBtnText: { color: COLORS.gold400, fontSize: 11, fontWeight: '800' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
  },
  eyebrow: { color: COLORS.gold600, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  sectionTitle: { color: COLORS.navy900, fontSize: 18, fontWeight: '800', marginTop: 2 },
  linkText: { color: COLORS.gold600, fontSize: 12, fontWeight: '700' },
  horizontalList: { marginHorizontal: -4 },
  productCard: {
    width: 158,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 10,
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  productImgWrap: {
    height: 112,
    borderRadius: 12,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productImg: { width: '100%', height: '100%' },
  placeholderCat: { color: COLORS.navy800, fontSize: 11, fontWeight: '600', textAlign: 'center', padding: 8 },
  discountPill: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: COLORS.gold500,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  discountText: { color: COLORS.navy950, fontSize: 9, fontWeight: '900' },
  productCat: { color: COLORS.slate500, fontSize: 10, marginTop: 8 },
  productName: { color: COLORS.navy900, fontSize: 13, fontWeight: '700', marginTop: 2, minHeight: 34 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 },
  priceText: { color: COLORS.navy900, fontSize: 14, fontWeight: '800' },
  mrpText: { color: COLORS.slate400, fontSize: 11, textDecorationLine: 'line-through' },
  deptGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  deptCard: {
    width: '48%',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  deptImgBox: { height: 96, backgroundColor: COLORS.navy900 },
  deptImg: { width: '100%', height: '100%' },
  deptArtwork: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.navy900 },
  subBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(7,19,39,0.85)',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  subBadgeText: { color: COLORS.gold400, fontSize: 9, fontWeight: '700' },
  deptBody: { padding: 10 },
  deptName: { color: COLORS.navy900, fontSize: 13, fontWeight: '700', minHeight: 34 },
  deptLink: { color: COLORS.gold600, fontSize: 11, fontWeight: '700', marginTop: 4 },
  occasionBox: {
    marginTop: 22,
    backgroundColor: COLORS.navy900,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(234,179,8,0.35)',
  },
  occasionEyebrow: { color: COLORS.gold400, fontSize: 10, fontWeight: '800' },
  occasionTitle: { color: COLORS.white, fontSize: 18, fontWeight: '800', marginTop: 2 },
  occasionPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  occasionPill: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(234,179,8,0.3)',
    backgroundColor: COLORS.navy950,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  occasionPillText: { color: COLORS.gold100, fontSize: 11, fontWeight: '600' },
});
