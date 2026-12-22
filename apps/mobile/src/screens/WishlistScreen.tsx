import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { mobileApiFetch, resolveMediaUrl } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { useMobileWishlistStore } from '../stores/wishlist-store';
import { COLORS } from '../theme/colors';
import type { MobileProduct } from '../types/catalog';

type Props = NativeStackScreenProps<RootStackParamList, 'Wishlist'>;

interface ServerWishlistRow {
  variantId: string;
  variant: {
    id: string;
    sellingPrice: string;
    discountPrice: string | null;
    product: {
      id: string;
      name: string;
      slug: string;
      images: Array<{ url: string }>;
    };
  };
}

interface FavDisplayItem {
  key: string;
  variantId: string;
  slug: string;
  name: string;
  price: string;
  imageUrl: string | null;
}

export function WishlistScreen({ navigation }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const wishlistIds = useMobileWishlistStore((s) => s.variantIds);
  const toggleWishlist = useMobileWishlistStore((s) => s.toggle);
  const syncFromServer = useMobileWishlistStore((s) => s.syncFromServer);

  const [items, setItems] = useState<FavDisplayItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadWishlist = useCallback(async () => {
    try {
      if (user) {
        const res = await mobileApiFetch<ServerWishlistRow[]>('/storefront/wishlist');
        if (res.success && res.data) {
          await syncFromServer();
          setItems(
            res.data.map((w) => ({
              key: w.variantId,
              variantId: w.variantId,
              slug: w.variant.product.slug,
              name: w.variant.product.name,
              price: w.variant.discountPrice ?? w.variant.sellingPrice,
              imageUrl: resolveMediaUrl(w.variant.product.images?.[0]?.url),
            })),
          );
          return;
        }
      }

      const prodRes = await mobileApiFetch<MobileProduct[]>(
        '/catalog/products?status=ACTIVE&limit=100',
      );
      if (prodRes.success && prodRes.data) {
        const mapped: FavDisplayItem[] = [];
        for (const p of prodRes.data) {
          const matchedVariant = p.variants.find((v) => wishlistIds.includes(v.id));
          if (matchedVariant) {
            mapped.push({
              key: matchedVariant.id,
              variantId: matchedVariant.id,
              slug: p.slug,
              name: p.name,
              price: matchedVariant.discountPrice ?? matchedVariant.sellingPrice,
              imageUrl: resolveMediaUrl(p.images?.[0]?.url),
            });
          }
        }
        setItems(mapped);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, wishlistIds, syncFromServer]);

  useEffect(() => {
    void loadWishlist();
  }, [loadWishlist]);

  const visibleItems = items.filter((it) => wishlistIds.includes(it.variantId));

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      {loading ? (
        <ActivityIndicator color={COLORS.navy900} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={visibleItems}
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadWishlist();
              }}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>No favourite gifts saved yet. Tap ♥ on any gift!</Text>
              <TouchableOpacity
                onPress={() => navigation.navigate('MainTabs', { screen: 'ShopTab' })}
                style={styles.emptyBtn}
              >
                <Text style={styles.emptyBtnText}>Browse Gift Shop →</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => navigation.navigate('ProductDetail', { slug: item.slug })}
              style={styles.card}
            >
              {item.imageUrl ? (
                <Image source={{ uri: item.imageUrl }} style={styles.img} />
              ) : (
                <View style={[styles.img, styles.imgPlaceholder]}>
                  <Text style={styles.imgText}>Gift</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.price}>₹{item.price}</Text>
              </View>
              <TouchableOpacity onPress={() => void toggleWishlist(item.variantId)}>
                <Text style={styles.remove}>Remove</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  list: {
    padding: 14,
    gap: 10,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  empty: { padding: 36, alignItems: 'center', gap: 12 },
  emptyText: { color: COLORS.slate500, fontSize: 13, textAlign: 'center' },
  emptyBtn: {
    backgroundColor: COLORS.gold500,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  emptyBtnText: { color: COLORS.navy950, fontSize: 13, fontWeight: '900' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  img: { width: 56, height: 56, borderRadius: 10 },
  imgPlaceholder: { backgroundColor: COLORS.navy50, alignItems: 'center', justifyContent: 'center' },
  imgText: { fontSize: 10, color: COLORS.navy800, fontWeight: '700' },
  name: { fontSize: 14, fontWeight: '700', color: COLORS.navy900 },
  price: { fontSize: 13, fontWeight: '800', color: COLORS.gold600, marginTop: 2 },
  remove: { fontSize: 12, color: COLORS.rose700, fontWeight: '700' },
});
