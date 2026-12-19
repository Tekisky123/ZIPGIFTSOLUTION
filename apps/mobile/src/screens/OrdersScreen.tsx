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
import { Ionicons } from '@expo/vector-icons';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

type Props = NativeStackScreenProps<RootStackParamList, 'Orders'>;

interface OrderRow {
  id: string;
  orderNumber: string;
  status: string;
  paymentMode?: string;
  paymentStatus?: string;
  grandTotal: string;
  couponCode?: string | null;
  discountTotal?: string | null;
  invoice?: { invoiceNumber: string } | null;
  createdAt: string;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    quantity: string | number;
    variant?: {
      product?: {
        slug?: string;
        images?: Array<{ url: string }>;
      } | null;
    } | null;
  }>;
}

export function OrdersScreen({ navigation }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setErrorMsg(null);
    try {
      const res = await mobileApiFetch<OrderRow[]>('/storefront/orders');
      if (res.success && res.data) {
        setOrders(res.data);
      } else {
        setErrorMsg(formatApiError(res.error, 'Could not load orders.'));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.msg}>Sign in to view your order history.</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('Auth', undefined)}
          style={styles.btn}
        >
          <Text style={styles.btnText}>Sign In →</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      {loading ? (
        <ActivityIndicator color={COLORS.navy900} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadOrders();
              }}
            />
          }
          ListHeaderComponent={
            <View style={{ gap: 8, marginBottom: 4 }}>
              {errorMsg ? (
                <View style={styles.errBox}>
                  <Text style={styles.errText}>{errorMsg}</Text>
                </View>
              ) : null}
              <TouchableOpacity
                onPress={() => navigation.navigate('TrackOrder')}
                style={styles.lookupBanner}
              >
                <Text style={styles.lookupText}>Need to track another Order ID by phone?</Text>
                <Text style={styles.lookupCta}>Lookup →</Text>
              </TouchableOpacity>
            </View>
          }
          ListEmptyComponent={
            !errorMsg ? (
              <Text style={styles.msg}>You have not placed any orders yet.</Text>
            ) : undefined
          }
          renderItem={({ item }) => {
            const firstItem = item.items?.[0];
            const firstItemName = firstItem?.productNameSnapshot;
            const thumbUrl = resolveMediaUrl(
              item.items
                ?.map((it) => it.variant?.product?.images?.[0]?.url)
                .find((u) => Boolean(u)),
            );
            return (
              <TouchableOpacity
                onPress={() => navigation.navigate('TrackOrder', { orderNumber: item.orderNumber })}
                style={styles.card}
              >
                <View style={styles.cardRow}>
                  <View style={styles.thumbWrap}>
                    {thumbUrl ? (
                      <Image source={{ uri: thumbUrl }} style={styles.thumbImg} resizeMode="cover" />
                    ) : (
                      <View style={styles.thumbFallback}>
                        <Ionicons name="gift-outline" size={22} color={COLORS.navy700} />
                      </View>
                    )}
                    {item.items.length > 1 ? (
                      <View style={styles.moreCountBadge}>
                        <Text style={styles.moreCountText}>+{item.items.length - 1}</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.row}>
                      <Text style={styles.orderNum}>{item.orderNumber}</Text>
                      <View style={styles.statusPill}>
                        <Text style={styles.statusText}>{item.status.replace(/_/g, ' ')}</Text>
                      </View>
                    </View>
                    {firstItemName ? (
                      <Text style={styles.itemPreview} numberOfLines={2}>
                        {firstItemName}
                        {item.items.length > 1 ? ` + ${item.items.length - 1} more` : ''}
                      </Text>
                    ) : null}
                    <Text style={styles.meta}>
                      {item.items?.length ?? 0} {item.items?.length === 1 ? 'item' : 'items'} · ₹
                      {item.grandTotal} · {new Date(item.createdAt).toLocaleDateString()}
                    </Text>
                    {item.invoice?.invoiceNumber ? (
                      <Text style={styles.invoiceTag}>Bill: {item.invoice.invoiceNumber}</Text>
                    ) : null}
                    <Text style={styles.trackLink}>Track Status &amp; View Bill →</Text>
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: COLORS.cream },
  msg: { color: COLORS.slate500, fontSize: 13, textAlign: 'center', marginTop: 20 },
  btn: { marginTop: 14, backgroundColor: COLORS.navy900, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  btnText: { color: COLORS.gold400, fontWeight: '800' },
  list: {
    padding: 14,
    gap: 10,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  lookupBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  lookupText: { fontSize: 12, color: COLORS.slate700, fontWeight: '600' },
  lookupCta: { fontSize: 12, color: COLORS.navy900, fontWeight: '800' },
  invoiceTag: { fontSize: 11, fontWeight: '700', color: COLORS.emerald700 },
  errBox: {
    backgroundColor: COLORS.rose50,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  errText: { color: COLORS.rose700, fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 6,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  orderNum: { fontSize: 14, fontWeight: '800', color: COLORS.navy900 },
  statusPill: { backgroundColor: COLORS.gold100, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusText: { fontSize: 10, fontWeight: '800', color: COLORS.navy900 },
  itemPreview: { fontSize: 12, fontWeight: '600', color: COLORS.navy800 },
  meta: { fontSize: 12, color: COLORS.slate500 },
  trackLink: { fontSize: 12, fontWeight: '700', color: COLORS.gold600 },
  cardRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  thumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  moreCountBadge: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    backgroundColor: COLORS.navy900,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  moreCountText: { color: COLORS.gold400, fontSize: 9, fontWeight: '900' },
  cardBody: { flex: 1, gap: 4 },
});
