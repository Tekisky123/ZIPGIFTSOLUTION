import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatApiError, mobileApiFetch } from '../lib/api';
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
  createdAt: string;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    quantity: string | number;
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
            errorMsg ? (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{errorMsg}</Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            !errorMsg ? (
              <Text style={styles.msg}>You have not placed any orders yet.</Text>
            ) : undefined
          }
          renderItem={({ item }) => {
            const firstItemName = item.items?.[0]?.productNameSnapshot;
            return (
              <TouchableOpacity
                onPress={() => navigation.navigate('TrackOrder', { orderNumber: item.orderNumber })}
                style={styles.card}
              >
                <View style={styles.row}>
                  <Text style={styles.orderNum}>{item.orderNumber}</Text>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusText}>{item.status.replace(/_/g, ' ')}</Text>
                  </View>
                </View>
                {firstItemName ? (
                  <Text style={styles.itemPreview} numberOfLines={1}>
                    {firstItemName}
                    {item.items.length > 1 ? ` + ${item.items.length - 1} more` : ''}
                  </Text>
                ) : null}
                <Text style={styles.meta}>
                  {item.items?.length ?? 0} items · ₹{item.grandTotal} ·{' '}
                  {new Date(item.createdAt).toLocaleDateString()}
                </Text>
                <Text style={styles.trackLink}>Track Status →</Text>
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
  list: { padding: 14, gap: 10 },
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
});
