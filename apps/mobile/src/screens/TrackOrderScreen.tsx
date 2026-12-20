import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatApiError, mobileApiFetch } from '../lib/api';
import { OrderBillCard, type BillOrderSummary } from '../components/OrderBillCard';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

type Props = NativeStackScreenProps<RootStackParamList, 'TrackOrder'>;

interface TrackedOrder extends BillOrderSummary {
  statusHistory?: Array<{
    id?: string;
    toStatus: string;
    note: string | null;
    createdAt: string;
  }>;
  shipments?: Array<{
    courierName: string | null;
    awbCode: string | null;
    status: string;
  }>;
}

const TIMELINE_STEPS = [
  { key: 'ORDER_PLACED', label: 'Order Placed' },
  { key: 'PAYMENT_VERIFICATION', label: 'Payment Verification' },
  { key: 'ORDER_CONFIRMED', label: 'Order Confirmed' },
  { key: 'PROCESSING', label: 'Preparing Gift' },
  { key: 'PACKING', label: 'Packing' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
] as const;

export function TrackOrderScreen({ route }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const [orderNumber, setOrderNumber] = useState(route.params?.orderNumber ?? '');
  const [phone, setPhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [tracked, setTracked] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const lookupOrder = useCallback(async (num: string, mobile?: string) => {
    const cleanNum = num.trim();
    setErrorMsg(null);
    if (!cleanNum) {
      const msg = 'Enter your order number (e.g. GSO-...).';
      setErrorMsg(msg);
      if (Platform.OS !== 'web') Alert.alert('Order Number', msg);
      return;
    }
    setLoading(true);
    try {
      const cleanMobile = mobile?.replace(/\D/g, '').slice(-10) ?? '';
      const qs = cleanMobile ? `?phone=${encodeURIComponent(cleanMobile)}` : '';
      const res = await mobileApiFetch<TrackedOrder>(
        `/storefront/track/${encodeURIComponent(cleanNum)}${qs}`,
      );
      if (!res.success || !res.data) {
        const msg = formatApiError(res.error, 'Check order number & phone.');
        setErrorMsg(msg);
        if (Platform.OS !== 'web') Alert.alert('Not Found', msg);
        setTracked(null);
        return;
      }
      setTracked(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setPhone('');
      setOrderNumber('');
      setTracked(null);
      setErrorMsg(null);
      return;
    }
    if (user.phone) {
      setPhone((prev) => prev || user.phone!.replace(/^\+91/, ''));
    }
  }, [user]);

  useEffect(() => {
    if (route.params?.orderNumber) {
      setOrderNumber(route.params.orderNumber);
      void lookupOrder(route.params.orderNumber, user?.phone ?? undefined);
    }
  }, [route.params?.orderNumber, user?.phone, lookupOrder]);

  const hasPresetOrder = Boolean(route.params?.orderNumber);
  const currentIdx = tracked
    ? TIMELINE_STEPS.findIndex((s) => s.key === tracked.status)
    : -1;
  const isTerminalIssue =
    tracked?.status === 'CANCELLED' || tracked?.status === 'RETURNED';
  const latestShipment = tracked?.shipments?.[0];

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {!hasPresetOrder ? (
          <View style={styles.card}>
            <Text style={styles.title}>Track Gift Order</Text>
            <TextInput
              placeholder="Order Number (e.g. GSO-XXXXXX)"
              value={orderNumber}
              onChangeText={setOrderNumber}
              autoCapitalize="characters"
              style={styles.input}
            />
            <TextInput
              placeholder={
                user ? 'Mobile Number (Optional when signed in)' : '10-digit Mobile Number *'
              }
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={10}
              style={styles.input}
            />
            <TouchableOpacity
              onPress={() => void lookupOrder(orderNumber, phone)}
              disabled={loading}
              style={[styles.btn, loading && { opacity: 0.65 }]}
            >
              <Text style={styles.btnText}>{loading ? 'Checking...' : 'Track Order →'}</Text>
            </TouchableOpacity>
            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}
          </View>
        ) : loading && !tracked ? (
          <ActivityIndicator size="large" color={COLORS.navy900} style={{ marginTop: 28 }} />
        ) : errorMsg && !tracked ? (
          <View style={styles.card}>
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
            <TouchableOpacity
              onPress={() => void lookupOrder(orderNumber, phone)}
              style={styles.btn}
            >
              <Text style={styles.btnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {tracked ? (
          <>
            <View style={styles.card}>
              <View style={styles.headerRow}>
                <Text selectable style={styles.orderTitle}>
                  Tracking ID: {tracked.orderNumber}
                </Text>
                <View
                  style={[
                    styles.statusPill,
                    isTerminalIssue && { backgroundColor: COLORS.rose50 },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      isTerminalIssue && { color: COLORS.rose700 },
                    ]}
                  >
                    {tracked.status.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>
              <Text style={styles.meta}>
                Total: ₹{tracked.grandTotal}
                {tracked.paymentMode ? ` · ${tracked.paymentMode}` : ''}
                {tracked.paymentStatus ? ` (${tracked.paymentStatus})` : ''}
              </Text>

              {latestShipment?.awbCode ? (
                <View style={styles.shipmentBox}>
                  <Text style={styles.shipmentTitle}>
                    Courier: {latestShipment.courierName ?? 'Standard'}
                  </Text>
                  <Text style={styles.shipmentSub}>
                    AWB: {latestShipment.awbCode} · {latestShipment.status}
                  </Text>
                </View>
              ) : null}

              <View style={{ marginTop: 10, gap: 10 }}>
                {TIMELINE_STEPS.map((step, idx) => {
                  const done = !isTerminalIssue && currentIdx >= idx;
                  return (
                    <View key={step.key} style={styles.stepRow}>
                      <View style={[styles.dot, done && styles.dotDone]} />
                      <Text style={[styles.stepText, done && styles.stepTextDone]}>
                        {step.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            <OrderBillCard order={tracked} lookupPhone={phone} />

            {tracked.statusHistory && tracked.statusHistory.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.subCardTitle}>Activity Updates</Text>
                {tracked.statusHistory.map((h, idx) => (
                  <View key={h.id ?? `${h.toStatus}-${idx}`} style={styles.historyRow}>
                    <Text style={styles.historyStatus}>
                      {h.toStatus.replace(/_/g, ' ')}
                    </Text>
                    {h.note ? <Text style={styles.historyNote}>{h.note}</Text> : null}
                    <Text style={styles.historyTime}>
                      {new Date(h.createdAt).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  scroll: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.navy900 },
  subCardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.navy900 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: COLORS.cream,
  },
  btn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: { color: COLORS.gold400, fontWeight: '800', fontSize: 13 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  orderTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy900, flex: 1 },
  statusPill: {
    backgroundColor: COLORS.gold100,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: { fontSize: 10, fontWeight: '800', color: COLORS.navy900 },
  meta: { fontSize: 12, color: COLORS.slate500 },
  shipmentBox: {
    backgroundColor: COLORS.navy50,
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
  shipmentTitle: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  shipmentSub: { fontSize: 11, color: COLORS.slate700 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.slate200 },
  dotDone: { backgroundColor: COLORS.gold500 },
  stepText: { fontSize: 13, color: COLORS.slate400, fontWeight: '600' },
  stepTextDone: { color: COLORS.navy900, fontWeight: '800' },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  itemName: { flex: 1, fontSize: 12, color: COLORS.navy900, fontWeight: '600' },
  itemPrice: { fontSize: 12, color: COLORS.navy900, fontWeight: '800' },
  historyRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
    gap: 2,
  },
  historyStatus: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  historyNote: { fontSize: 11, color: COLORS.slate700 },
  historyTime: { fontSize: 10, color: COLORS.slate400 },
  errorBox: {
    backgroundColor: COLORS.rose50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.rose700,
  },
  errorText: { fontSize: 12, fontWeight: '700', color: COLORS.rose700 },
});
