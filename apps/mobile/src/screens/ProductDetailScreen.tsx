import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { useMobileCartStore } from '../stores/cart-store';
import { useMobileWishlistStore } from '../stores/wishlist-store';
import { COLORS } from '../theme/colors';
import type { MobileProduct, MobileProductDetailResponse } from '../types/catalog';

type Props = NativeStackScreenProps<RootStackParamList, 'ProductDetail'>;

export function ProductDetailScreen({ route, navigation }: Props) {
  const { slug } = route.params;
  const addItem = useMobileCartStore((s) => s.addItem);
  const wishlistIds = useMobileWishlistStore((s) => s.variantIds);
  const toggleWishlist = useMobileWishlistStore((s) => s.toggle);

  const [product, setProduct] = useState<MobileProduct | null>(null);
  const [recommendations, setRecommendations] = useState<MobileProduct[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [giftWrapRequired, setGiftWrapRequired] = useState(false);
  const [giftMessage, setGiftMessage] = useState('');
  const [customNameText, setCustomNameText] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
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
  const availQty =
    variant.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0;
  const imgUri = resolveMediaUrl(product.images?.[0]?.url);
  const isFav = wishlistIds.includes(variant.id);
  const wrapFee = Number(product.customizationConfig?.giftWrapFee ?? 49);
  const totalWrapFee = giftWrapRequired ? wrapFee * quantity : 0;

  function handleSelectVariant(variantId: string) {
    setSelectedVariantId(variantId);
    setQuantity(1);
  }

  function handleAddToCart() {
    if (!product || !variant) return;
    if (availQty < quantity) {
      Alert.alert('Unavailable', 'Requested quantity exceeds available stock.');
      return;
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
    Alert.alert('Added to Cart', `${product.name} added to your bag.`, [
      { text: 'Keep Shopping', style: 'cancel' },
      {
        text: 'Go to Cart',
        onPress: () => navigation.navigate('MainTabs', { screen: 'CartTab' }),
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.imageCard}>
          {imgUri ? (
            <Image source={{ uri: imgUri }} style={styles.image} resizeMode="cover" />
          ) : (
            <Text style={styles.imgPlaceholder}>{product.category?.name ?? 'Gift'}</Text>
          )}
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

        <View style={styles.body}>
          <Text style={styles.catLabel}>{product.category?.name ?? 'Gifts'}</Text>
          <Text style={styles.title}>{product.name}</Text>

          <View style={styles.priceRow}>
            <Text style={styles.price}>₹{unitPrice}</Text>
            {mrp > unitPrice ? <Text style={styles.mrp}>₹{mrp}</Text> : null}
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
                  fontWeight: '700',
                }}
              >
                {availQty > 0 ? `${availQty} In Stock` : 'Out of Stock'}
              </Text>
            </View>
          </View>

          {product.variants.length > 1 ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Select Variant</Text>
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

          <View style={styles.section}>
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
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Description</Text>
              <Text style={styles.desc}>{product.description}</Text>
            </View>
          ) : null}

          {recommendations.length > 0 ? (
            <View style={styles.section}>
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
      </ScrollView>

      <View style={styles.footer}>
        <View>
          <Text style={styles.footerLabel}>Total</Text>
          <Text style={styles.footerTotal}>₹{unitPrice * quantity + totalWrapFee}</Text>
        </View>
        <TouchableOpacity
          disabled={availQty <= 0}
          onPress={handleAddToCart}
          style={[styles.addBtn, availQty <= 0 && { opacity: 0.45 }]}
        >
          <Text style={styles.addBtnText}>
            {availQty > 0 ? 'Add to Bag →' : 'Currently Out of Stock'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.cream },
  scrollContent: { paddingBottom: 28 },
  imageCard: {
    height: 280,
    backgroundColor: COLORS.navy50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', height: '100%' },
  imgPlaceholder: { color: COLORS.navy800, fontWeight: '700' },
  wishlistBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    backgroundColor: 'rgba(255,255,255,0.92)',
    padding: 10,
    borderRadius: 999,
  },
  body: { padding: 16 },
  catLabel: { color: COLORS.gold600, fontSize: 12, fontWeight: '700' },
  title: { color: COLORS.navy900, fontSize: 22, fontWeight: '800', marginTop: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  price: { color: COLORS.navy900, fontSize: 22, fontWeight: '900' },
  mrp: { color: COLORS.slate400, fontSize: 14, textDecorationLine: 'line-through' },
  stockBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  section: { marginTop: 18 },
  sectionLabel: { color: COLORS.navy900, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  variantRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantChip: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  variantChipActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  variantText: { fontSize: 12, fontWeight: '600', color: COLORS.navy900 },
  variantTextActive: { color: COLORS.gold400 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: { fontSize: 16, fontWeight: '800', color: COLORS.navy900 },
  qtyNum: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  wrapRow: {
    marginTop: 12,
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
    marginTop: 16,
    backgroundColor: COLORS.white,
    borderRadius: 14,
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
    backgroundColor: COLORS.cream,
  },
  desc: { fontSize: 13, lineHeight: 19, color: COLORS.slate700 },
  recCard: {
    width: 136,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 8,
    marginRight: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  recImgBox: {
    height: 86,
    borderRadius: 8,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recPlaceholder: { fontSize: 11, fontWeight: '700', color: COLORS.navy800 },
  recTitle: { fontSize: 12, fontWeight: '700', color: COLORS.navy900, marginTop: 6, minHeight: 30 },
  recPrice: { fontSize: 13, fontWeight: '800', color: COLORS.gold600, marginTop: 2 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
  },
  footerLabel: { fontSize: 11, color: COLORS.slate500 },
  footerTotal: { fontSize: 18, fontWeight: '900', color: COLORS.navy900 },
  addBtn: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 12,
  },
  addBtnText: { color: COLORS.gold400, fontWeight: '800', fontSize: 14 },
});
