import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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
import { AppTextInput as TextInput } from '../components/AppTextInput';
import { CategoryFilterBar } from '../components/CategoryFilterBar';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import type { CustomerTabParamList, RootStackParamList } from '../navigation/types';
import { useMobileWishlistStore } from '../stores/wishlist-store';
import { COLORS } from '../theme/colors';
import {
  getProductAvailableQty,
  type MobileCategory,
  type MobileProduct,
} from '../types/catalog';

type Props = CompositeScreenProps<
  BottomTabScreenProps<CustomerTabParamList, 'ShopTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

type ShopQuickFilter = 'all' | 'inStock' | 'under500' | 'lowToHigh' | 'custom';

export function ShopScreen({ navigation, route }: Props) {
  const { width } = useWindowDimensions();
  const numCols = width >= 1020 ? 4 : width >= 680 ? 3 : 2;
  const wishlistIds = useMobileWishlistStore((s) => s.variantIds);
  const toggleWishlist = useMobileWishlistStore((s) => s.toggle);

  const [categories, setCategories] = useState<MobileCategory[]>([]);
  const [products, setProducts] = useState<MobileProduct[]>([]);
  const [search, setSearch] = useState(route.params?.search ?? '');
  const [selectedCategoryId, setSelectedCategoryId] = useState(route.params?.categoryId ?? '');
  const [quickFilter, setQuickFilter] = useState<ShopQuickFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (route.params?.categoryId !== undefined) {
      setSelectedCategoryId(route.params.categoryId);
    }
    if (route.params?.search !== undefined) {
      setSearch(route.params.search);
    }
  }, [route.params]);

  useEffect(() => {
    mobileApiFetch<MobileCategory[]>('/catalog/categories')
      .then((res) => {
        if (res.success && res.data) setCategories(res.data);
      })
      .catch(() => undefined);
  }, []);

  const loadProducts = useCallback(async () => {
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({ status: 'ACTIVE', limit: '60' });
      if (search.trim()) params.set('search', search.trim());
      if (selectedCategoryId) params.set('categoryId', selectedCategoryId);
      const res = await mobileApiFetch<MobileProduct[]>(`/catalog/products?${params.toString()}`);
      if (res.success && res.data) {
        setProducts(res.data);
      } else {
        setErrorMsg(formatApiError(res.error, 'Could not load catalog.'));
      }
    } catch {
      setErrorMsg('Unable to reach backend API.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, selectedCategoryId]);

  useEffect(() => {
    setLoading(true);
    void loadProducts();
  }, [loadProducts]);

  const sortedProducts = useMemo(() => {
    const base = products.filter((p) => {
      if (quickFilter === 'inStock') return getProductAvailableQty(p) > 0;
      if (quickFilter === 'custom') return p.isCustomizable;
      if (quickFilter === 'under500') {
        const v = p.variants?.[0];
        const price = Number(v?.discountPrice ?? v?.sellingPrice ?? 0);
        return price > 0 && price <= 500;
      }
      return true;
    });

    return [...base].sort((a, b) => {
      const aStock = getProductAvailableQty(a) > 0 ? 1 : 0;
      const bStock = getProductAvailableQty(b) > 0 ? 1 : 0;
      if (quickFilter === 'lowToHigh') {
        const ap = Number(a.variants?.[0]?.discountPrice ?? a.variants?.[0]?.sellingPrice ?? 0);
        const bp = Number(b.variants?.[0]?.discountPrice ?? b.variants?.[0]?.sellingPrice ?? 0);
        if (bStock !== aStock) return bStock - aStock;
        return ap - bp;
      }
      return bStock - aStock;
    });
  }, [products, quickFilter]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Amazon-Style Navy Search Header */}
      <View style={styles.topBar}>
        <View style={styles.topTitleRow}>
          <Text style={styles.title}>Gift Catalog</Text>
          <Text style={styles.countPill}>{sortedProducts.length} items</Text>
        </View>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={17} color={COLORS.slate500} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search hampers, teddy, watches, resin..."
            style={[
              styles.searchInput,
              Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
            ]}
          />
          {search.length > 0 ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={17} color={COLORS.slate400} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.filterContainer}>
        <CategoryFilterBar
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
          compactLimit={5}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickChipRow}
        >
          {(
            [
              ['all', 'Featured'],
              ['inStock', 'In Stock'],
              ['under500', 'Under ₹500'],
              ['lowToHigh', 'Price: Low to High'],
              ['custom', 'Customisable'],
            ] as const
          ).map(([key, label]) => {
            const active = quickFilter === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setQuickFilter(key)}
                style={[styles.quickChip, active && styles.quickChipActive]}
              >
                <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading && !refreshing ? (
        <ActivityIndicator color={COLORS.navy900} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          key={`shop-cols-${numCols}`}
          data={sortedProducts}
          keyExtractor={(item) => item.id}
          numColumns={numCols}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[styles.gridContent, width >= 1020 && styles.gridContentWide]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadProducts();
              }}
            />
          }
          ListHeaderComponent={
            errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="search-outline" size={28} color={COLORS.slate400} />
              <Text style={styles.emptyText}>
                {errorMsg ? 'Pull down to retry loading gifts.' : 'No products matched this filter yet.'}
              </Text>
              {(search || selectedCategoryId || quickFilter !== 'all') ? (
                <TouchableOpacity
                  onPress={() => {
                    setSearch('');
                    setSelectedCategoryId('');
                    setQuickFilter('all');
                  }}
                  style={styles.resetFilterBtn}
                >
                  <Text style={styles.resetFilterText}>Clear Filters</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          }
          renderItem={({ item }) => {
            const v = item.variants?.[0];
            const price = Number(v?.discountPrice ?? v?.sellingPrice ?? 0);
            const mrp = Number(v?.mrp ?? 0);
            const discountPct = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
            const avail = getProductAvailableQty(item);
            const imgUri = resolveMediaUrl(item.images?.[0]?.url);
            const isFav = v ? wishlistIds.includes(v.id) : false;

            return (
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => navigation.navigate('ProductDetail', { slug: item.slug })}
                style={[
                  styles.card,
                  {
                    flex: 1,
                    maxWidth: numCols === 4 ? '24.2%' : numCols === 3 ? '32.3%' : '48.8%',
                  },
                ]}
              >
                <View style={styles.cardImgBox}>
                  {imgUri ? (
                    <Image source={{ uri: imgUri }} style={styles.cardImg} resizeMode="cover" />
                  ) : (
                    <Text style={styles.cardPlaceholder}>{item.category?.name ?? 'Gift'}</Text>
                  )}
                  {discountPct > 0 ? (
                    <View style={styles.discountBadge}>
                      <Text style={styles.discountBadgeText}>{discountPct}% OFF</Text>
                    </View>
                  ) : null}
                  {v ? (
                    <TouchableOpacity
                      onPress={() => void toggleWishlist(v.id)}
                      style={styles.heartBtn}
                    >
                      <Ionicons
                        name={isFav ? 'heart' : 'heart-outline'}
                        size={16}
                        color={isFav ? COLORS.rose700 : COLORS.navy900}
                      />
                    </TouchableOpacity>
                  ) : null}
                </View>

                <Text style={styles.cardCat} numberOfLines={1}>
                  {item.category?.name ?? 'Gifts'}
                </Text>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {item.name}
                </Text>

                <View style={styles.priceLine}>
                  <Text style={styles.cardPrice}>₹{price}</Text>
                  {mrp > price ? <Text style={styles.cardMrp}>₹{mrp}</Text> : null}
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.deliveryTag}>
                    {avail > 0 ? '⚡ Fastest Delivery' : 'Restocking soon'}
                  </Text>
                  <View
                    style={[
                      styles.stockBadge,
                      { backgroundColor: avail > 0 ? COLORS.emerald50 : COLORS.rose50 },
                    ]}
                  >
                    <Text
                      style={{
                        color: avail > 0 ? COLORS.emerald700 : COLORS.rose700,
                        fontSize: 9,
                        fontWeight: '800',
                      }}
                    >
                      {avail > 0 ? 'In Stock' : 'Out'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  topBar: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
  },
  topTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { color: COLORS.white, fontSize: 18, fontWeight: '800' },
  countPill: {
    color: COLORS.gold400,
    fontSize: 11,
    fontWeight: '800',
    backgroundColor: COLORS.navy800,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: 12,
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
  filterContainer: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate200,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 8,
  },
  quickChipRow: { gap: 7, paddingRight: 8 },
  quickChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.cream,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  quickChipActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.navy900,
  },
  quickChipText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  quickChipTextActive: { color: COLORS.gold400, fontWeight: '800' },
  gridContent: { padding: 10, paddingBottom: 32 },
  gridContentWide: { width: '100%', maxWidth: 1120, alignSelf: 'center' },
  gridRow: { gap: 10, marginBottom: 10 },
  errorBox: {
    backgroundColor: COLORS.rose50,
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { color: COLORS.rose700, fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  cardImgBox: {
    height: 136,
    borderRadius: 12,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardImg: { width: '100%', height: '100%' },
  cardPlaceholder: {
    color: COLORS.navy800,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    padding: 6,
  },
  discountBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: COLORS.rose700,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  discountBadgeText: { color: COLORS.white, fontSize: 9, fontWeight: '900' },
  heartBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 999,
    padding: 5,
  },
  cardCat: { fontSize: 10, color: COLORS.slate500, marginTop: 8 },
  cardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy900,
    marginTop: 2,
    minHeight: 34,
  },
  priceLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 5 },
  cardPrice: { fontSize: 16, fontWeight: '900', color: COLORS.navy900 },
  cardMrp: { fontSize: 11, color: COLORS.slate400, textDecorationLine: 'line-through' },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 4,
  },
  deliveryTag: { fontSize: 10, fontWeight: '700', color: COLORS.emerald700 },
  stockBadge: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  emptyBox: { padding: 36, alignItems: 'center', gap: 10 },
  emptyText: { color: COLORS.slate500, fontSize: 13 },
  resetFilterBtn: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  resetFilterText: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },
});
