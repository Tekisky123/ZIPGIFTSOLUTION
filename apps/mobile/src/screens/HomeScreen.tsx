import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AiGiftStudioSection } from '../components/AiGiftStudioSection';
import { type PromoBannerSlide } from '../components/AnimatedPromoBannerScene';
import { AnimatedPromoCarousel } from '../components/AnimatedPromoCarousel';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import { MagicalGiftingOverlay } from '../components/MagicalGiftingOverlay';
import { PhotoQuoteSpotlight } from '../components/PhotoQuoteSpotlight';
import { ShopStudioShowcase, type StudioServiceItem } from '../components/ShopStudioShowcase';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import { DELIVERED_SAMPLE_IMAGES, DEPARTMENT_IMAGES, GS_BRAND_LOGO, HERO_BANNER_IMAGES } from '../lib/banners';
import type { CustomerTabParamList, RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { useMobileCartStore } from '../stores/cart-store';
import { useMobileWishlistStore } from '../stores/wishlist-store';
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

const HERO_SLIDES: PromoBannerSlide[] = [
  {
    id: 'gift-sale',
    scene: 'gift-sale',
    badge: 'MEGA GIFT SALE · UP TO 25% OFF',
    title: 'Festive & Surprise Gift Sale',
    subtitle: 'Luxury hampers, crystal keepsakes, watches & perfumes with fastest delivery.',
    ctaLabel: 'Grab Sale Deals',
    highlightTag: '25% OFF',
    target: 'shop',
    image: HERO_BANNER_IMAGES.megaSale,
  },
  {
    id: 'photo-quote',
    scene: 'photo-quote',
    badge: 'CUSTOM PHOTO QUOTE · FREE ESTIMATE',
    title: 'Upload Any Gift Photo or Reel',
    subtitle:
      'Share a photo of the hamper or gift you like — we craft it & send your price estimate.',
    ctaLabel: 'Get Photo Quote',
    highlightTag: 'FREE QUOTE',
    target: 'quote',
    image: DELIVERED_SAMPLE_IMAGES.resinArt,
  },
  {
    id: 'custom-hamper',
    scene: 'custom-hamper',
    badge: 'FASTEST DELIVERY · NANDED',
    title: 'Custom Gift Hampers & Resin Art',
    subtitle: 'Combine multiple gifts, upload Instagram/photo inspiration & pre-book fastest dispatch.',
    ctaLabel: 'Build Custom Hamper',
    highlightTag: 'MIX & WRAP',
    target: 'hamper',
    image: HERO_BANNER_IMAGES.customHamper,
  },
  {
    id: 'event-setup',
    scene: 'event-setup',
    badge: '3–4 HR VENUE SETUP · NANDED',
    title: 'Birthday & Event Party Decoration',
    subtitle: 'Our team arrives 3–4 hours prior to set up balloons, lights & backdrop curtains.',
    ctaLabel: 'Book Event Setup',
    highlightTag: 'FROM ₹499',
    target: 'party',
    image: HERO_BANNER_IMAGES.partySetup,
  },
  {
    id: 'surprise-express',
    scene: 'surprise-express',
    badge: 'SURPRISE SPECIALISTS',
    title: 'Surprise Gifts Delivered Right on Time',
    subtitle: 'Curated surprises with handwritten notes & instant WhatsApp/SMS tracking.',
    ctaLabel: 'Explore Gifts',
    highlightTag: 'FASTEST',
    target: 'shop',
    image: HERO_BANNER_IMAGES.surpriseGifts,
  },
];

const SALE_DEALS = [
  { tag: 'FLASH SALE', text: 'Up to 25% OFF on Luxury Hampers & Perfumes', target: 'shop' as const },
  {
    tag: 'PHOTO QUOTE',
    text: 'Share a photo or Reel you like & get a custom gift estimate fast',
    target: 'quote' as const,
  },
  { tag: 'COMBO OFFER', text: 'Flat ₹49 Hamper Wrap + Greeting Card on Combos', target: 'hamper' as const },
  { tag: 'FREE DELIVERY', text: 'Fastest Nanded Dispatch & Free Delivery Above ₹999', target: 'shop' as const },
  { tag: 'PARTY SPECIAL', text: '3–4 Hr Venue Balloon Setup Starting ~₹499', target: 'party' as const },
] as const;

const CURATED_QUADS: readonly StudioServiceItem[] = [
  {
    title: 'Festive & Top Deals',
    sub: 'Up to 25% OFF',
    benefit: 'Curated gifts & flash offers',
    ctaLabel: 'Shop Deals',
    icon: 'pricetag',
    bgTone: '#0A1A36',
    target: 'shop',
    image: HERO_BANNER_IMAGES.megaSale,
  },
  {
    title: 'Custom Hampers',
    sub: 'Combine & Wrap',
    benefit: 'Pick items & wrap your box',
    ctaLabel: 'Build Box',
    icon: 'gift',
    bgTone: '#0F254A',
    target: 'hamper',
    image: HERO_BANNER_IMAGES.customHamper,
  },
  {
    title: 'Photo Quotes',
    sub: 'Free Studio Estimate',
    benefit: 'Share photo for price quote',
    ctaLabel: 'Get Quote',
    icon: 'camera',
    bgTone: '#081833',
    target: 'quote',
    image: DELIVERED_SAMPLE_IMAGES.resinArt,
  },
  {
    title: 'Event Setup',
    sub: '3–4 Hr Venue Setup',
    benefit: 'Full balloon & stage decor',
    ctaLabel: 'Book Setup',
    icon: 'sparkles',
    bgTone: '#122A52',
    target: 'party',
    image: HERO_BANNER_IMAGES.partySetup,
  },
];

const FOCUSED_SLUGS = new Set([
  'wedding-culture-traditions',
  'bulk-orders-corporate-gifting',
  'mr-doctor-gifting',
]);

export function HomeScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const isWide = width >= 880;
  const user = useMobileAuthStore((s) => s.user);
  const appliedCouponCode = useMobileCartStore((s) => s.appliedCouponCode);
  const setSpinModalOpen = useMobileCartStore((s) => s.setSpinModalOpen);
  const wishlistIds = useMobileWishlistStore((s) => s.variantIds);
  const toggleWishlist = useMobileWishlistStore((s) => s.toggle);

  const [homeSearch, setHomeSearch] = useState('');
  const [bannerVisible, setBannerVisible] = useState(true);
  const [bannerBounds, setBannerBounds] = useState({ y: 0, height: 220 });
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
    const saleTimer = setInterval(() => {
      setActiveSale((p) => (p + 1) % SALE_DEALS.length);
    }, 6000);
    return () => clearInterval(saleTimer);
  }, []);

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

  function handleSearchSubmit() {
    const q = homeSearch.trim();
    navigation.navigate('ShopTab', q ? { search: q } : undefined);
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Amazon-Inspired Sticky Navy Brand + Search Header */}
      <View style={styles.headerShell}>
        <View style={styles.headerTopRow}>
          <View style={styles.brandRow}>
            <View style={styles.logoBadge}>
              <Image
                source={GS_BRAND_LOGO}
                style={styles.logoImage}
                resizeMode="contain"
                accessibilityLabel="Gift Solution Logo"
              />
            </View>
            <View style={styles.brandDivider} />
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                GiftSolution<Text style={styles.brandAccent}>Online</Text>
              </Text>
              <Text style={styles.brandSubtitle} numberOfLines={1}>
                Nanded Flagship • Fastest Delivery
              </Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => navigation.navigate('Wishlist')}
              style={styles.iconBtn}
              accessibilityLabel="Wishlist"
            >
              <Ionicons name="heart" size={18} color={COLORS.gold400} />
              {wishlistIds.length > 0 ? (
                <View style={styles.wishCountDot}>
                  <Text style={styles.wishCountText}>
                    {wishlistIds.length > 9 ? '9+' : wishlistIds.length}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate(user ? 'Orders' : 'Auth', undefined)}
              style={styles.userPill}
            >
              <Text style={styles.userPillText}>
                {user ? `Hi, ${user.fullName.split(' ')[0]}` : 'Sign In'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={17} color={COLORS.slate500} />
          <TextInput
            value={homeSearch}
            onChangeText={setHomeSearch}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
            placeholder="Search GiftSolutionOnline (hampers, teddy, watches...)"
            style={[
              styles.searchInput,
              Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
            ]}
          />
          {homeSearch.length > 0 ? (
            <TouchableOpacity onPress={() => setHomeSearch('')}>
              <Ionicons name="close-circle" size={17} color={COLORS.slate400} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={handleSearchSubmit}
            style={styles.searchGoBtn}
            accessibilityLabel="Search gifts"
          >
            <Ionicons name="arrow-forward" size={15} color={COLORS.navy950} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Delivery Location Sub-Bar */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => navigation.navigate(user ? 'SavedAddresses' : 'ShopTab', undefined)}
        style={styles.locationBar}
      >
        <Ionicons name="location-outline" size={15} color={COLORS.gold400} />
        <Text style={styles.locationText} numberOfLines={1}>
          Delivering to <Text style={styles.locationBold}>Nanded 431601</Text> · Fastest Delivery ·
          Free above ₹999
        </Text>
        <Ionicons name="chevron-forward" size={14} color={COLORS.navy100} />
      </TouchableOpacity>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
        scrollEventThrottle={64}
        onScroll={(e) => {
          const scrollY = e.nativeEvent.contentOffset.y;
          const viewportH = e.nativeEvent.layoutMeasurement.height;
          const top = bannerBounds.y;
          const bottom = bannerBounds.y + bannerBounds.height;
          const isVisible = bottom > scrollY + 24 && top < scrollY + viewportH - 24;
          if (isVisible !== bannerVisible) {
            setBannerVisible(isVisible);
          }
        }}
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

        {/* Amazon-Style Horizontal Category Stories Rail */}
        {mainCategories.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.storyRail}
          >
            <TouchableOpacity
              onPress={() => navigation.navigate('ShopTab', undefined)}
              style={styles.storyItem}
            >
              <View style={[styles.storyCircle, styles.storyAllCircle]}>
                <Ionicons name="grid" size={22} color={COLORS.gold400} />
              </View>
              <Text style={styles.storyLabel} numberOfLines={2}>
                All Gifts
              </Text>
            </TouchableOpacity>
            {mainCategories.slice(0, 12).map((cat) => {
              const localImg = DEPARTMENT_IMAGES[cat.slug];
              const remoteImg = resolveMediaUrl(cat.imageUrl);
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => navigation.navigate('ShopTab', { categoryId: cat.id })}
                  style={styles.storyItem}
                >
                  <View style={styles.storyCircle}>
                    {localImg ? (
                      <Image source={localImg} style={styles.storyImg} resizeMode="cover" />
                    ) : remoteImg ? (
                      <Image source={{ uri: remoteImg }} style={styles.storyImg} resizeMode="cover" />
                    ) : (
                      <Ionicons name="gift-outline" size={22} color={COLORS.navy700} />
                    )}
                  </View>
                  <Text style={styles.storyLabel} numberOfLines={2}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Amazon-Style Animated Promotional Banner Carousel */}
        <View
          onLayout={(e) => {
            const { y, height } = e.nativeEvent.layout;
            setBannerBounds({ y, height });
          }}
          style={{ position: 'relative' }}
        >
          <AnimatedPromoCarousel
            slides={HERO_SLIDES}
            isVisibleInViewport={bannerVisible}
            onSelectTarget={openAction}
            height={isWide ? 242 : 216}
          />
          <MagicalGiftingOverlay isActive={bannerVisible} />
        </View>

        {/* Live Deals Ticker */}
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

        {/* Amazon-Inspired Top Customer Shortcuts */}
        <View style={[styles.quickGrid, width >= 680 && styles.quickGridFourCol]}>
          {(
            [
              {
                key: 'offers',
                title: 'Offers & Coupons',
                sub: 'Deals & discounts',
                icon: 'pricetag',
                featured: true,
                onPress: () => openAction('shop'),
              },
              {
                key: 'orders',
                title: 'My Orders',
                sub: user ? 'Status & bills' : 'Orders & tracking',
                icon: 'receipt-outline',
                onPress: () => navigation.navigate(user ? 'Orders' : 'TrackOrder'),
              },
              {
                key: 'wishlist',
                title: 'Wishlist',
                sub:
                  wishlistIds.length > 0
                    ? `${wishlistIds.length} saved item${wishlistIds.length === 1 ? '' : 's'}`
                    : 'Saved favourites',
                icon: 'heart-outline',
                badgeCount: wishlistIds.length,
                onPress: () => navigation.navigate('Wishlist'),
              },
              {
                key: 'spin',
                title: 'Spin & Win',
                sub: appliedCouponCode ? `Code: ${appliedCouponCode}` : 'Rewards & coupons',
                icon: 'trophy-outline',
                onPress: () => setSpinModalOpen(true),
              },
            ] as Array<{
              key: string;
              title: string;
              sub: string;
              icon: keyof typeof Ionicons.glyphMap;
              featured?: boolean;
              badgeCount?: number;
              onPress: () => void;
            }>
          ).map((shortcut) => (
            <TouchableOpacity
              key={shortcut.key}
              activeOpacity={0.82}
              onPress={shortcut.onPress}
              accessibilityRole="button"
              accessibilityLabel={shortcut.title}
              style={[
                styles.quickTile,
                width >= 680 && styles.quickTileFourCol,
                shortcut.featured && styles.quickTileFeatured,
              ]}
            >
              <View
                style={[
                  styles.quickIconCircle,
                  shortcut.featured && styles.quickIconCircleFeatured,
                ]}
              >
                <Ionicons
                  name={shortcut.icon}
                  size={18}
                  color={shortcut.featured ? COLORS.navy950 : COLORS.navy900}
                />
                {shortcut.badgeCount ? (
                  <View style={styles.quickBadgeDot}>
                    <Text style={styles.quickBadgeText}>
                      {shortcut.badgeCount > 9 ? '9+' : shortcut.badgeCount}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.quickTextWrap}>
                <Text
                  style={[
                    styles.quickTileTitle,
                    shortcut.featured && styles.quickTileTitleFeatured,
                  ]}
                  numberOfLines={1}
                >
                  {shortcut.title}
                </Text>
                <Text
                  style={[
                    styles.quickTileSub,
                    shortcut.featured && styles.quickTileSubFeatured,
                  ]}
                  numberOfLines={1}
                >
                  {shortcut.sub}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Amazon-Style High-Impact Studio Promotional Cards */}
        <ShopStudioShowcase
          items={CURATED_QUADS}
          onSelectService={openAction}
          onExploreAll={() => navigation.navigate('ShopTab', undefined)}
        />

        {/* Highlighted Photo Quotes Spotlight & Interactive Popup */}
        <PhotoQuoteSpotlight onOpenQuote={() => openAction('quote')} />

        {/* Popular Gifts & Combos */}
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
            {displayProducts.slice(0, 8).map((p) => {
              const v = p.variants?.[0];
              if (!v) return null;
              const price = Number(v.discountPrice ?? v.sellingPrice);
              const mrp = Number(v.mrp);
              const discountPct = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
              const imgUri = resolveMediaUrl(p.images?.[0]?.url);
              const isFav = wishlistIds.includes(v.id);
              return (
                <TouchableOpacity
                  key={p.id}
                  activeOpacity={0.9}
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
                    <TouchableOpacity
                      onPress={() => void toggleWishlist(v.id)}
                      style={styles.cardHeartBtn}
                      accessibilityLabel={`Toggle wishlist for ${p.name}`}
                    >
                      <Ionicons
                        name={isFav ? 'heart' : 'heart-outline'}
                        size={15}
                        color={isFav ? COLORS.rose700 : COLORS.navy900}
                      />
                    </TouchableOpacity>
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
                  <View style={styles.deliveryBadgeRow}>
                    <Ionicons name="flash" size={10} color={COLORS.emerald700} />
                    <Text style={styles.deliveryBadgeText}>Fastest Delivery</Text>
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

        {/* Featured & Trending Gifts Grid */}
        {displayProducts.length > 0 ? (
          <View style={styles.featuredCard}>
            <View style={styles.quadHeader}>
              <View>
                <Text style={styles.eyebrow}>TRENDING RIGHT NOW</Text>
                <Text style={styles.quadTitle}>Featured Gifts</Text>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('ShopTab', undefined)}>
                <Text style={styles.linkText}>Shop all →</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.featuredGrid}>
              {(displayProducts.length >= 8
                ? displayProducts.slice(4, 8)
                : displayProducts.slice(0, 4)
              ).map((p) => {
                const v = p.variants?.[0];
                if (!v) return null;
                const price = Number(v.discountPrice ?? v.sellingPrice);
                const mrp = Number(v.mrp);
                const discountPct = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
                const imgUri = resolveMediaUrl(p.images?.[0]?.url);
                return (
                  <TouchableOpacity
                    key={`feat-${p.id}`}
                    activeOpacity={0.9}
                    onPress={() => navigation.navigate('ProductDetail', { slug: p.slug })}
                    style={[styles.featuredTile, isWide && { width: '23.8%' }]}
                  >
                    <View style={styles.featuredImgBox}>
                      {imgUri ? (
                        <Image source={{ uri: imgUri }} style={styles.quadImg} resizeMode="cover" />
                      ) : (
                        <Ionicons name="gift-outline" size={24} color={COLORS.navy700} />
                      )}
                      {discountPct > 0 ? (
                        <View style={styles.discountPill}>
                          <Text style={styles.discountText}>{discountPct}% OFF</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.featuredName} numberOfLines={2}>
                      {p.name}
                    </Text>
                    <View style={styles.priceRow}>
                      <Text style={styles.featuredPrice}>₹{price}</Text>
                      {mrp > price ? <Text style={styles.mrpText}>₹{mrp}</Text> : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}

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

        {/* Shop by Department */}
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
                style={[styles.deptCard, isWide && { width: '32%' }]}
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
  headerShell: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  logoBadge: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  logoImage: { width: '100%', height: '100%' },
  brandDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(250, 204, 21, 0.45)',
    flexShrink: 0,
  },
  brandTextWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  brandTitle: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.25,
    lineHeight: 20,
  },
  brandAccent: { color: COLORS.gold400 },
  brandSubtitle: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 10.5,
    fontWeight: '500',
    lineHeight: 14,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  iconBtn: {
    padding: 7,
    borderRadius: 10,
    backgroundColor: COLORS.navy800,
    borderWidth: 1,
    borderColor: COLORS.navy700,
  },
  wishCountDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.rose700,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  wishCountText: { color: COLORS.white, fontSize: 9, fontWeight: '900' },
  userPill: {
    backgroundColor: COLORS.gold500,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  userPillText: { color: COLORS.navy950, fontWeight: '800', fontSize: 12 },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingLeft: 12,
    paddingRight: 5,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
    fontSize: 13,
    color: COLORS.navy900,
  },
  searchGoBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },

  locationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.navy800,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(234, 179, 8, 0.25)',
  },
  locationText: { flex: 1, color: COLORS.navy100, fontSize: 11 },
  locationBold: { color: COLORS.white, fontWeight: '800' },

  scroll: { flex: 1, backgroundColor: COLORS.cream },
  scrollContent: { padding: 14, paddingBottom: 32, gap: 14 },
  scrollContentWide: { width: '100%', maxWidth: 1120, alignSelf: 'center' },

  storyRail: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 12,
  },
  storyItem: { width: 68, alignItems: 'center', gap: 5 },
  storyCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.navy50,
    borderWidth: 1.5,
    borderColor: COLORS.gold500,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyAllCircle: { backgroundColor: COLORS.navy900, borderColor: COLORS.gold400 },
  storyImg: { width: '100%', height: '100%' },
  storyLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.navy900,
    textAlign: 'center',
    lineHeight: 13,
  },

  errorBanner: {
    backgroundColor: COLORS.rose50,
    borderWidth: 1,
    borderColor: COLORS.rose700,
    borderRadius: 14,
    padding: 12,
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

  featuredCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 12,
  },
  featuredGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  featuredTile: {
    width: '48.2%',
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    gap: 4,
  },
  featuredImgBox: {
    height: 104,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: COLORS.navy50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredName: {
    color: COLORS.navy900,
    fontSize: 12,
    fontWeight: '700',
    minHeight: 32,
    marginTop: 2,
  },
  featuredPrice: { color: COLORS.navy900, fontSize: 14, fontWeight: '900' },

  saleStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.navy950,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(234,179,8,0.45)',
  },
  saleTag: {
    backgroundColor: COLORS.gold500,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  saleTagText: { color: COLORS.navy950, fontSize: 10, fontWeight: '900' },
  saleHeadline: { flex: 1, color: COLORS.gold100, fontSize: 12, fontWeight: '600' },

  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 9,
  },
  quickGridFourCol: {
    flexWrap: 'nowrap',
    gap: 10,
  },
  quickTile: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    shadowColor: COLORS.navy950,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    position: 'relative',
  },
  quickTileFourCol: {
    flex: 1,
    width: undefined,
  },
  quickTileFeatured: {
    backgroundColor: COLORS.gold50,
    borderColor: COLORS.gold500,
    borderWidth: 1.5,
    shadowColor: COLORS.gold600,
    shadowOpacity: 0.16,
  },
  quickIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.gold50,
    borderWidth: 1,
    borderColor: COLORS.gold100,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    position: 'relative',
  },
  quickIconCircleFeatured: {
    backgroundColor: COLORS.gold500,
    borderColor: COLORS.gold600,
  },
  quickBadgeDot: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.rose700,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: COLORS.white,
  },
  quickBadgeText: {
    color: COLORS.white,
    fontSize: 8.5,
    fontWeight: '900',
  },
  quickTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 1.5,
  },
  quickTileTitle: {
    color: COLORS.navy900,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: -0.2,
  },
  quickTileTitleFeatured: {
    color: COLORS.navy950,
    fontWeight: '900',
  },
  quickTileSub: {
    color: COLORS.slate500,
    fontSize: 10.5,
    fontWeight: '600',
  },
  quickTileSubFeatured: {
    color: COLORS.gold700,
    fontWeight: '700',
  },

  quadSectionCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 12,
  },
  quadHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  quadTitle: { color: COLORS.navy900, fontSize: 16, fontWeight: '800', marginTop: 2 },
  quadGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  quadTile: {
    width: '48.2%',
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    gap: 4,
  },
  quadImgBox: {
    height: 82,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: COLORS.navy900,
  },
  quadImg: { width: '100%', height: '100%' },
  quadTileTitle: { color: COLORS.navy900, fontSize: 12, fontWeight: '800', marginTop: 2 },
  quadTileSub: { color: COLORS.gold700, fontSize: 10, fontWeight: '700' },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  eyebrow: { color: COLORS.gold600, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  sectionTitle: { color: COLORS.navy900, fontSize: 18, fontWeight: '800', marginTop: 2 },
  linkText: { color: COLORS.gold700, fontSize: 12, fontWeight: '800' },

  horizontalList: { marginHorizontal: -4 },
  productCard: {
    width: 168,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 10,
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  productImgWrap: {
    height: 126,
    borderRadius: 12,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productImg: { width: '100%', height: '100%' },
  placeholderCat: {
    color: COLORS.navy800,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    padding: 8,
  },
  discountPill: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: COLORS.rose700,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  discountText: { color: COLORS.white, fontSize: 9, fontWeight: '900' },
  cardHeartBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 999,
    padding: 5,
  },
  productCat: { color: COLORS.slate500, fontSize: 10, marginTop: 8 },
  productName: {
    color: COLORS.navy900,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
    minHeight: 34,
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 5 },
  priceText: { color: COLORS.navy900, fontSize: 16, fontWeight: '900' },
  mrpText: { color: COLORS.slate400, fontSize: 11, textDecorationLine: 'line-through' },
  deliveryBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 4,
  },
  deliveryBadgeText: { color: COLORS.emerald700, fontSize: 10, fontWeight: '700' },

  deptGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  deptCard: {
    width: '48.2%',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  deptImgBox: { height: 96, backgroundColor: COLORS.navy900 },
  deptImg: { width: '100%', height: '100%' },
  deptArtwork: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.navy900,
  },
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
  deptLink: { color: COLORS.gold700, fontSize: 11, fontWeight: '800', marginTop: 4 },

  occasionBox: {
    marginTop: 4,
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
