import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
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

export function ShopScreen({ navigation, route }: Props) {
  const wishlistIds = useMobileWishlistStore((s) => s.variantIds);
  const toggleWishlist = useMobileWishlistStore((s) => s.toggle);

  const [categories, setCategories] = useState<MobileCategory[]>([]);
  const [products, setProducts] = useState<MobileProduct[]>([]);
  const [search, setSearch] = useState(route.params?.search ?? '');
  const [selectedMainId, setSelectedMainId] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState(route.params?.categoryId ?? '');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (route.params?.categoryId !== undefined) {
      setSelectedCategoryId(route.params.categoryId);
      setSelectedMainId(route.params.categoryId);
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

  const topCategories = categories.filter((c) => !c.parentId && c.slug !== 'test');
  const activeParentId =
    categories.find((c) => c.id === selectedCategoryId)?.parentId ??
    (topCategories.some((c) => c.id === selectedCategoryId) ? selectedCategoryId : selectedMainId);
  const subcategories = activeParentId
    ? categories.filter((c) => c.parentId === activeParentId)
    : [];

  const sortedProducts = [...products].sort((a, b) => {
    const aStock = getProductAvailableQty(a) > 0 ? 1 : 0;
    const bStock = getProductAvailableQty(b) > 0 ? 1 : 0;
    return bStock - aStock;
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={styles.title}>Shop Gifts</Text>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={COLORS.slate400} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search hampers, teddy, watches..."
            placeholderTextColor={COLORS.slate400}
            style={styles.searchInput}
          />
          {search.length > 0 ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={COLORS.slate400} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.filterContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          <TouchableOpacity
            onPress={() => {
              setSelectedMainId('');
              setSelectedCategoryId('');
            }}
            style={[styles.chip, !selectedCategoryId && styles.chipActive]}
          >
            <Text style={[styles.chipText, !selectedCategoryId && styles.chipTextActive]}>
              All Categories
            </Text>
          </TouchableOpacity>
          {topCategories.map((cat) => {
            const active = activeParentId === cat.id && selectedCategoryId !== '';
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => {
                  setSelectedMainId(cat.id);
                  setSelectedCategoryId(cat.id);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {subcategories.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.chipsScroll, { paddingTop: 4 }]}
          >
            <TouchableOpacity
              onPress={() => setSelectedCategoryId(activeParentId)}
              style={[
                styles.subChip,
                selectedCategoryId === activeParentId && styles.subChipActive,
              ]}
            >
              <Text
                style={[
                  styles.subChipText,
                  selectedCategoryId === activeParentId && styles.subChipTextActive,
                ]}
              >
                All in Department
              </Text>
            </TouchableOpacity>
            {subcategories.map((sub) => {
              const active = selectedCategoryId === sub.id;
              return (
                <TouchableOpacity
                  key={sub.id}
                  onPress={() => setSelectedCategoryId(sub.id)}
                  style={[styles.subChip, active && styles.subChipActive]}
                >
                  <Text style={[styles.subChipText, active && styles.subChipTextActive]}>
                    {sub.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {loading && !refreshing ? (
        <ActivityIndicator color={COLORS.navy900} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={sortedProducts}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.gridContent}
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
              <Text style={styles.emptyText}>
                {errorMsg ? 'Pull down to retry loading gifts.' : 'No products matched this filter yet.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const v = item.variants?.[0];
            const price = v?.discountPrice ?? v?.sellingPrice ?? '0';
            const avail = getProductAvailableQty(item);
            const imgUri = resolveMediaUrl(item.images?.[0]?.url);
            const isFav = v ? wishlistIds.includes(v.id) : false;

            return (
              <TouchableOpacity
                onPress={() => navigation.navigate('ProductDetail', { slug: item.slug })}
                style={styles.card}
              >
                <View style={styles.cardImgBox}>
                  {imgUri ? (
                    <Image source={{ uri: imgUri }} style={styles.cardImg} resizeMode="cover" />
                  ) : (
                    <Text style={styles.cardPlaceholder}>{item.category?.name ?? 'Gift'}</Text>
                  )}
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
                <View style={styles.cardFooter}>
                  <Text style={styles.cardPrice}>₹{price}</Text>
                  <View
                    style={[
                      styles.stockBadge,
                      { backgroundColor: avail > 0 ? COLORS.emerald50 : COLORS.rose50 },
                    ]}
                  >
                    <Text
                      style={{
                        color: avail > 0 ? COLORS.emerald700 : COLORS.rose700,
                        fontSize: 10,
                        fontWeight: '700',
                      }}
                    >
                      {avail > 0 ? 'In Stock' : 'Out of Stock'}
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
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  title: { color: COLORS.white, fontSize: 18, fontWeight: '800', marginBottom: 10 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.navy900 },
  filterContainer: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate200,
    paddingVertical: 8,
  },
  chipsScroll: { paddingHorizontal: 14, gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.slate100,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.navy900 },
  chipTextActive: { color: COLORS.gold400 },
  subChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.gold50,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  subChipActive: { backgroundColor: COLORS.gold500 },
  subChipText: { fontSize: 11, fontWeight: '600', color: COLORS.navy900 },
  subChipTextActive: { fontWeight: '800', color: COLORS.navy950 },
  gridContent: { padding: 12, paddingBottom: 32 },
  gridRow: { justifyContent: 'space-between', marginBottom: 12 },
  errorBox: {
    backgroundColor: COLORS.rose50,
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { color: COLORS.rose700, fontSize: 12, fontWeight: '700' },
  card: {
    width: '48.5%',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  cardImgBox: {
    height: 124,
    borderRadius: 12,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardImg: { width: '100%', height: '100%' },
  cardPlaceholder: { color: COLORS.navy800, fontSize: 11, fontWeight: '600', textAlign: 'center', padding: 6 },
  heartBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 999,
    padding: 5,
  },
  cardCat: { fontSize: 10, color: COLORS.slate500, marginTop: 8 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: COLORS.navy900, marginTop: 2, minHeight: 34 },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  cardPrice: { fontSize: 14, fontWeight: '800', color: COLORS.navy900 },
  stockBadge: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  emptyBox: { padding: 36, alignItems: 'center' },
  emptyText: { color: COLORS.slate500, fontSize: 13 },
});
