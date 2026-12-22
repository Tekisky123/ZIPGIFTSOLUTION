import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { useMobileCartStore } from '../stores/cart-store';
import { useMobileWishlistStore } from '../stores/wishlist-store';
import { COLORS } from '../theme/colors';
import type {
  MobileProduct,
  MobileProductDetailResponse,
  MobileProductReview,
} from '../types/catalog';

type Props = NativeStackScreenProps<RootStackParamList, 'ProductDetail'>;

export function ProductDetailScreen({ route, navigation }: Props) {
  const { slug } = route.params;
  const { width } = useWindowDimensions();
  const isWide = width >= 840;
  const user = useMobileAuthStore((s) => s.user);
  const addItem = useMobileCartStore((s) => s.addItem);
  const cartCount = useMobileCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const wishlistIds = useMobileWishlistStore((s) => s.variantIds);
  const toggleWishlist = useMobileWishlistStore((s) => s.toggle);

  const [product, setProduct] = useState<MobileProduct | null>(null);
  const [recommendations, setRecommendations] = useState<MobileProduct[]>([]);
  const [reviews, setReviews] = useState<MobileProductReview[]>([]);
  const [reviewSummary, setReviewSummary] = useState({ averageRating: 0, reviewCount: 0 });
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [showReviewBox, setShowReviewBox] = useState(false);
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revError, setRevError] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [giftWrapRequired, setGiftWrapRequired] = useState(false);
  const [giftMessage, setGiftMessage] = useState('');
  const [customNameText, setCustomNameText] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cartFeedback, setCartFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setActiveImageIdx(0);
    mobileApiFetch<MobileProductDetailResponse | MobileProduct>(
      `/storefront/products/${encodeURIComponent(slug)}`,
    )
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          const payload = res.data as MobileProductDetailResponse;
          const resolvedProduct =
            payload.product ?? (res.data as unknown as MobileProduct);
          if (resolvedProduct && Array.isArray(resolvedProduct.variants)) {
            setProduct(resolvedProduct);
            setRecommendations(Array.isArray(payload.recommendations) ? payload.recommendations : []);
            setReviews(Array.isArray(payload.reviews) ? payload.reviews : []);
            if (payload.reviewSummary) setReviewSummary(payload.reviewSummary);
            setSelectedVariantId(resolvedProduct.variants[0]?.id ?? '');
            setQuantity(1);
          } else {
            setErrorMsg('Invalid product details received.');
          }
        } else {
          setErrorMsg(formatApiError(res.error, 'Product not found.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.navy900} />
      </SafeAreaView>
    );
  }

  if (!product || !product.variants || product.variants.length === 0) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={{ color: COLORS.slate500, textAlign: 'center', paddingHorizontal: 24 }}>
          {errorMsg ?? 'Product or variants unavailable.'}
        </Text>
      </SafeAreaView>
    );
  }

  const variant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  if (!variant) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={{ color: COLORS.slate500 }}>Variant not available.</Text>
      </SafeAreaView>
    );
  }

  const unitPrice = Number(variant.discountPrice ?? variant.sellingPrice);
  const mrp = Number(variant.mrp);
  const discountPct = mrp > unitPrice ? Math.round(((mrp - unitPrice) / mrp) * 100) : 0;
  const availQty =
    variant.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0;
  const imageUrls = (product.images ?? [])
    .map((img) => resolveMediaUrl(img.url))
    .filter((u): u is string => Boolean(u));
  const imgUri = imageUrls[activeImageIdx] ?? imageUrls[0] ?? null;
  const isFav = wishlistIds.includes(variant.id);
  const wrapFee = Number(product.customizationConfig?.giftWrapFee ?? 49);
  const totalWrapFee = giftWrapRequired ? wrapFee * quantity : 0;

  function handleSelectVariant(variantId: string) {
    setSelectedVariantId(variantId);
    setQuantity(1);
  }

  function addCurrentItemToBag(): boolean {
    if (!product || !variant) return false;
    if (availQty < quantity) {
      const msg = 'Requested quantity exceeds available stock.';
      setCartFeedback({ type: 'error', text: msg });
      if (Platform.OS !== 'web') Alert.alert('Unavailable', msg);
      return false;
    }
    addItem({
      variantId: variant.id,
      productName: product.name,
      variantName: variant.variantName,
      sku: variant.sku,
      unitPrice,
      quantity,
      giftWrapRequired,
      giftWrapFee: wrapFee,
      giftMessage: giftMessage.trim() || undefined,
      customNameText: customNameText.trim() || undefined,
      imageUrl: imgUri ?? undefined,
    });
    return true;
  }

  function handleAddToCart() {
    if (!addCurrentItemToBag() || !product) return;
    setCartFeedback({
      type: 'success',
      text: `Added ${quantity} × ${product.name} to your bag.`,
    });
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 2000);
    if (Platform.OS !== 'web') {
      Alert.alert('Added to Cart', `${product.name} added to your bag.`, [
        { text: 'Keep Shopping', style: 'cancel' },
        {
          text: 'Go to Cart',
          onPress: () => navigation.navigate('MainTabs', { screen: 'CartTab' }),
        },
      ]);
    }
  }

  function handleBuyNow() {
    if (!addCurrentItemToBag()) return;
    navigation.navigate('MainTabs', { screen: 'CartTab' });
  }

  async function handleSubmitProductReview() {
    if (!product) return;
    setRevError(null);
    if (!user) {
      navigation.navigate('Auth', undefined);
      return;
    }
    if (revComment.trim().length < 3) {
      setRevError('Please write at least a short review comment.');
      return;
    }
    setRevSubmitting(true);
    try {
      const res = await mobileApiFetch('/storefront/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          rating: revRating,
          title: revTitle.trim() || undefined,
          comment: revComment.trim(),
        }),
      });
      if (!res.success) {
        setRevError(formatApiError(res.error, 'Could not submit review.'));
        return;
      }
      setShowReviewBox(false);
      setRevTitle('');
      setRevComment('');
      const refreshed = await mobileApiFetch<MobileProductDetailResponse>(
        `/storefront/products/${encodeURIComponent(slug)}`,
      );
      if (refreshed.success && refreshed.data) {
        if (Array.isArray(refreshed.data.reviews)) setReviews(refreshed.data.reviews);
        if (refreshed.data.reviewSummary) setReviewSummary(refreshed.data.reviewSummary);
      }
    } finally {
      setRevSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
      >
        <View style={isWide ? styles.wideGrid : undefined}>
          {/* Image Gallery Stage */}
          <View style={isWide ? styles.wideLeftCol : undefined}>
            <View style={styles.imageCard}>
              {imgUri ? (
                <Image source={{ uri: imgUri }} style={styles.image} resizeMode="cover" />
              ) : (
                <View style={styles.imgFallbackBox}>
                  <Ionicons name="gift-outline" size={44} color={COLORS.navy700} />
                  <Text style={styles.imgPlaceholder}>{product.category?.name ?? 'Gift'}</Text>
                </View>
              )}
              {discountPct > 0 ? (
                <View style={styles.imgDiscountPill}>
                  <Text style={styles.imgDiscountText}>{discountPct}% OFF</Text>
                </View>
              ) : null}
              <TouchableOpacity
                onPress={() => void toggleWishlist(variant.id)}
                style={styles.wishlistBtn}
              >
                <Ionicons
                  name={isFav ? 'heart' : 'heart-outline'}
                  size={20}
                  color={isFav ? COLORS.rose700 : COLORS.navy900}
                />
              </TouchableOpacity>
            </View>

            {imageUrls.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.thumbStrip}
              >
                {imageUrls.map((url, idx) => (
                  <TouchableOpacity
                    key={`${url}-${idx}`}
                    onPress={() => setActiveImageIdx(idx)}
                    style={[styles.thumbItem, idx === activeImageIdx && styles.thumbItemActive]}
                  >
                    <Image source={{ uri: url }} style={styles.image} resizeMode="cover" />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}
          </View>

          {/* Info & Amazon-Style Buy Box */}
          <View style={[styles.body, isWide && styles.wideRightCol]}>
            <View style={styles.metaTopRow}>
              <Text style={styles.catLabel}>{product.category?.name ?? 'Gifts'}</Text>
              {reviewSummary.reviewCount > 0 ? (
                <View style={styles.ratingPill}>
                  <Ionicons name="star" size={12} color={COLORS.gold500} />
                  <Text style={styles.ratingPillText}>
                    {reviewSummary.averageRating} ({reviewSummary.reviewCount})
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.title}>{product.name}</Text>

            {/* Price & Savings Block */}
            <View style={styles.priceCard}>
              <View style={styles.priceRow}>
                {discountPct > 0 ? (
                  <Text style={styles.discountPctText}>-{discountPct}%</Text>
                ) : null}
                <Text style={styles.price}>₹{unitPrice}</Text>
                <View
                  style={[
                    styles.stockBadge,
                    { backgroundColor: availQty > 0 ? COLORS.emerald50 : COLORS.rose50 },
                  ]}
                >
                  <Text
                    style={{
                      color: availQty > 0 ? COLORS.emerald700 : COLORS.rose700,
                      fontSize: 11,
                      fontWeight: '800',
                    }}
                  >
                    {availQty > 0 ? `${availQty} In Stock` : 'Out of Stock'}
                  </Text>
                </View>
              </View>
              {mrp > unitPrice ? (
                <Text style={styles.mrp}>
                  M.R.P.: <Text style={styles.mrpStrike}>₹{mrp}</Text> · Inclusive of all taxes
                </Text>
              ) : (
                <Text style={styles.mrp}>Inclusive of all taxes</Text>
              )}

              <View style={styles.trustGrid}>
                <View style={styles.trustItem}>
                  <Ionicons name="flash-outline" size={14} color={COLORS.emerald700} />
                  <Text style={styles.trustText}>Fastest Delivery</Text>
                </View>
                <View style={styles.trustItem}>
                  <Ionicons name="car-outline" size={14} color={COLORS.navy900} />
                  <Text style={styles.trustText}>Free Delivery ₹999+</Text>
                </View>
                <View style={styles.trustItem}>
                  <Ionicons name="receipt-outline" size={14} color={COLORS.navy900} />
                  <Text style={styles.trustText}>GST Invoice</Text>
                </View>
              </View>
            </View>

            {product.variants.length > 1 ? (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionLabel}>Select Variant: {variant.variantName}</Text>
                <View style={styles.variantRow}>
                  {product.variants.map((v) => (
                    <TouchableOpacity
                      key={v.id}
                      onPress={() => handleSelectVariant(v.id)}
                      style={[
                        styles.variantChip,
                        v.id === variant.id && styles.variantChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.variantText,
                          v.id === variant.id && styles.variantTextActive,
                        ]}
                      >
                        {v.variantName}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.sectionCard}>
              <View style={styles.qtyRow}>
                <Text style={styles.sectionLabel}>Quantity</Text>
                <View style={styles.qtyControl}>
                  <TouchableOpacity
                    onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                    style={styles.qtyBtn}
                  >
                    <Text style={styles.qtyBtnText}>−</Text>
                  </TouchableOpacity>
                  <Text style={styles.qtyNum}>{quantity}</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setQuantity((q) => Math.min(Math.max(1, Math.floor(availQty)), q + 1))
                    }
                    style={styles.qtyBtn}
                  >
                    <Text style={styles.qtyBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.wrapRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.wrapTitle}>Add Luxury Gift Wrapping (+₹{wrapFee}/qty)</Text>
                  <Text style={styles.wrapSub}>Navy &amp; gold satin ribbon presentation</Text>
                </View>
                <Switch
                  value={giftWrapRequired}
                  onValueChange={setGiftWrapRequired}
                  trackColor={{ true: COLORS.gold500, false: COLORS.slate200 }}
                />
              </View>
            </View>

            {product.isCustomizable ? (
              <View style={styles.customBox}>
                <Text style={styles.customTitle}>Personalise Your Gift</Text>
                <TextInput
                  placeholder="Custom Name to Print / Engrave (optional)"
                  value={customNameText}
                  onChangeText={setCustomNameText}
                  maxLength={120}
                  style={styles.input}
                />
                <TextInput
                  placeholder="Write a greeting card message (optional)"
                  value={giftMessage}
                  onChangeText={setGiftMessage}
                  multiline
                  numberOfLines={3}
                  maxLength={500}
                  style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                />
              </View>
            ) : null}

            {product.description ? (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionLabel}>About This Gift</Text>
                <Text style={styles.desc}>{product.description}</Text>
              </View>
            ) : null}

            <View style={styles.reviewsCard}>
              <View style={styles.reviewsHeader}>
                <View>
                  <Text style={styles.customTitle}>
                    Customer Reviews{' '}
                    {reviewSummary.reviewCount > 0
                      ? `· ★ ${reviewSummary.averageRating} (${reviewSummary.reviewCount})`
                      : ''}
                  </Text>
                  <Text style={styles.wrapSub}>
                    {reviewSummary.reviewCount === 0
                      ? 'Be the first to review this gift'
                      : 'Verified shopper feedback'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    if (!user) {
                      navigation.navigate('Auth', undefined);
                      return;
                    }
                    setShowReviewBox((v) => !v);
                  }}
                  style={styles.writeRevBtn}
                >
                  <Text style={styles.writeRevText}>
                    {showReviewBox ? 'Close' : 'Write Review'}
                  </Text>
                </TouchableOpacity>
              </View>

              {showReviewBox ? (
                <View style={styles.revForm}>
                  <View style={styles.revStars}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <TouchableOpacity key={star} onPress={() => setRevRating(star)}>
                        <Ionicons
                          name={star <= revRating ? 'star' : 'star-outline'}
                          size={24}
                          color={COLORS.gold500}
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    placeholder="Headline (Optional)"
                    value={revTitle}
                    onChangeText={setRevTitle}
                    style={styles.input}
                  />
                  <TextInput
                    placeholder="Write your review..."
                    value={revComment}
                    onChangeText={setRevComment}
                    multiline
                    style={[styles.input, { minHeight: 64 }]}
                  />
                  {revError ? <Text style={styles.revErrText}>{revError}</Text> : null}
                  <TouchableOpacity
                    onPress={() => void handleSubmitProductReview()}
                    disabled={revSubmitting}
                    style={styles.submitRevBtn}
                  >
                    <Text style={styles.submitRevText}>
                      {revSubmitting ? 'Posting...' : 'Post Review'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {reviews.map((r) => (
                <View key={r.id} style={styles.revRow}>
                  <View style={styles.revTop}>
                    <Text style={styles.revAuthor}>{r.authorName}</Text>
                    <Text style={styles.revRating}>★ {r.rating}/5</Text>
                  </View>
                  {r.isVerifiedPurchase ? (
                    <Text style={styles.revVerified}>Verified Purchase ✓</Text>
                  ) : null}
                  {r.title ? <Text style={styles.revTitle}>{r.title}</Text> : null}
                  <Text style={styles.desc}>{r.comment}</Text>
                </View>
              ))}
            </View>

            {recommendations.length > 0 ? (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionLabel}>Similar Gifts You May Like</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {recommendations.map((rec) => {
                    const rv = rec.variants?.[0];
                    const rImg = resolveMediaUrl(rec.images?.[0]?.url);
                    if (!rv) return null;
                    return (
                      <TouchableOpacity
                        key={rec.id}
                        onPress={() => navigation.push('ProductDetail', { slug: rec.slug })}
                        style={styles.recCard}
                      >
                        <View style={styles.recImgBox}>
                          {rImg ? (
                            <Image source={{ uri: rImg }} style={styles.image} resizeMode="cover" />
                          ) : (
                            <Text style={styles.recPlaceholder}>Gift</Text>
                          )}
                        </View>
                        <Text style={styles.recTitle} numberOfLines={2}>
                          {rec.name}
                        </Text>
                        <Text style={styles.recPrice}>
                          ₹{rv.discountPrice ?? rv.sellingPrice}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      {cartFeedback ? (
        <View
          style={[
            styles.toastBar,
            cartFeedback.type === 'success' ? styles.toastSuccess : styles.toastError,
          ]}
        >
          <Text
            style={[
              styles.toastText,
              cartFeedback.type === 'success' ? styles.toastTextSuccess : styles.toastTextError,
            ]}
          >
            {cartFeedback.text}
          </Text>
          {cartFeedback.type === 'success' ? (
            <TouchableOpacity
              onPress={() => navigation.navigate('MainTabs', { screen: 'CartTab' })}
              style={styles.toastActionBtn}
            >
              <Text style={styles.toastActionText}>View Bag ({cartCount}) →</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <View style={styles.footer}>
        <View style={{ minWidth: 74 }}>
          <Text style={styles.footerLabel}>Total</Text>
          <Text style={styles.footerTotal}>₹{unitPrice * quantity + totalWrapFee}</Text>
        </View>
        <View style={styles.footerBtns}>
          <TouchableOpacity
            disabled={availQty <= 0}
            onPress={handleAddToCart}
            style={[
              styles.addBtn,
              justAdded && { backgroundColor: COLORS.emerald700 },
              availQty <= 0 && { opacity: 0.45 },
            ]}
          >
            <Text style={[styles.addBtnText, justAdded && { color: COLORS.white }]}>
              {availQty <= 0 ? 'Out of Stock' : justAdded ? 'Added ✓' : 'Add to Bag'}
            </Text>
          </TouchableOpacity>
          {availQty > 0 ? (
            <TouchableOpacity onPress={handleBuyNow} style={styles.buyNowBtn}>
              <Text style={styles.buyNowBtnText}>Buy Now →</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.cream },
  scrollContent: { paddingBottom: 28 },
  scrollContentWide: { width: '100%', maxWidth: 1080, alignSelf: 'center', padding: 16 },
  wideGrid: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  wideLeftCol: { flex: 5, minWidth: 0 },
  wideRightCol: { flex: 6, minWidth: 0, padding: 0 },
  imageCard: {
    height: 300,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  imgFallbackBox: { alignItems: 'center', gap: 8 },
  imgPlaceholder: { color: COLORS.navy800, fontWeight: '700' },
  imgDiscountPill: {
    position: 'absolute',
    top: 14,
    left: 14,
    backgroundColor: COLORS.rose700,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  imgDiscountText: { color: COLORS.white, fontSize: 11, fontWeight: '900' },
  wishlistBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    padding: 10,
    borderRadius: 999,
  },
  thumbStrip: { paddingHorizontal: 14, paddingTop: 10, gap: 8 },
  thumbItem: {
    width: 56,
    height: 56,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.white,
  },
  thumbItemActive: { borderColor: COLORS.gold500, borderWidth: 2 },
  body: { padding: 14, gap: 12 },
  metaTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  catLabel: { color: COLORS.gold700, fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  ratingPillText: { fontSize: 11, fontWeight: '800', color: COLORS.navy900 },
  title: { color: COLORS.navy900, fontSize: 21, fontWeight: '900', lineHeight: 26 },
  priceCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 6,
  },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  discountPctText: { color: COLORS.rose700, fontSize: 20, fontWeight: '800' },
  price: { color: COLORS.navy900, fontSize: 24, fontWeight: '900' },
  mrp: { color: COLORS.slate500, fontSize: 12 },
  mrpStrike: { textDecorationLine: 'line-through', color: COLORS.slate400 },
  stockBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  trustGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate100,
  },
  trustItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  trustText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  sectionCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  sectionLabel: { color: COLORS.navy900, fontSize: 13, fontWeight: '800' },
  variantRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantChip: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.cream,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  variantChipActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  variantText: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  variantTextActive: { color: COLORS.gold400 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  qtyBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: { fontSize: 16, fontWeight: '800', color: COLORS.navy900 },
  qtyNum: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  wrapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.gold50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    padding: 12,
  },
  wrapTitle: { fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  wrapSub: { fontSize: 11, color: COLORS.slate500 },
  customBox: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  customTitle: { fontSize: 14, fontWeight: '800', color: COLORS.navy900 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.navy900,
    backgroundColor: COLORS.cream,
  },
  desc: { fontSize: 13, lineHeight: 20, color: COLORS.slate700 },
  recCard: {
    width: 142,
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 8,
    marginRight: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  recImgBox: {
    height: 92,
    borderRadius: 8,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recPlaceholder: { fontSize: 11, fontWeight: '700', color: COLORS.navy800 },
  recTitle: { fontSize: 12, fontWeight: '700', color: COLORS.navy900, marginTop: 6, minHeight: 30 },
  recPrice: { fontSize: 14, fontWeight: '900', color: COLORS.navy900, marginTop: 2 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
  },
  footerLabel: { fontSize: 11, color: COLORS.slate500 },
  footerTotal: { fontSize: 19, fontWeight: '900', color: COLORS.navy900 },
  footerBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addBtn: {
    backgroundColor: COLORS.gold500,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
  },
  addBtnText: { color: COLORS.navy950, fontWeight: '900', fontSize: 13 },
  buyNowBtn: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
  },
  buyNowBtnText: { color: COLORS.gold400, fontWeight: '900', fontSize: 13 },
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  toastSuccess: {
    backgroundColor: COLORS.emerald50,
    borderTopColor: COLORS.emerald700,
  },
  toastError: {
    backgroundColor: COLORS.rose50,
    borderTopColor: COLORS.rose700,
  },
  toastText: { flex: 1, fontSize: 12, fontWeight: '700' },
  toastTextSuccess: { color: COLORS.emerald700 },
  toastTextError: { color: COLORS.rose700 },
  toastActionBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  toastActionText: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },
  reviewsCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  reviewsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  writeRevBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  writeRevText: { color: COLORS.gold400, fontSize: 11, fontWeight: '800' },
  revForm: { gap: 8, paddingTop: 4 },
  revStars: { flexDirection: 'row', gap: 8 },
  revErrText: { fontSize: 12, color: COLORS.rose700, fontWeight: '700' },
  submitRevBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  submitRevText: { color: COLORS.navy950, fontSize: 12, fontWeight: '900' },
  revRow: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate100,
    gap: 3,
  },
  revTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  revAuthor: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  revRating: { fontSize: 12, fontWeight: '800', color: COLORS.gold600 },
  revVerified: { fontSize: 10, fontWeight: '700', color: COLORS.emerald700 },
  revTitle: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
});
