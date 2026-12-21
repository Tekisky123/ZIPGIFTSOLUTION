import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatApiError, mobileApiFetch } from '../lib/api';
import { OrderBillCard, type BillOrderSummary } from '../components/OrderBillCard';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

type Props = NativeStackScreenProps<RootStackParamList, 'TrackOrder'>;

interface TrackedOrder extends BillOrderSummary {
  scheduledDeliveryDate?: string | null;
  statusHistory?: Array<{
    id?: string;
    toStatus: string;
    note: string | null;
    createdAt: string;
  }>;
  shipments?: Array<{
    courierName: string | null;
    awbCode: string | null;
    trackingUrl?: string | null;
    status: string;
  }>;
  notifications?: Array<{
    id: string;
    channel: 'WHATSAPP' | 'SMS' | 'EMAIL' | 'INTERNAL';
    templateName: string;
    messageText: string | null;
    status: string;
    createdAt: string;
  }>;
}

const ALL_STAGES = [
  { key: 'ORDER_PLACED', label: 'Order Placed', hint: 'Received by studio' },
  { key: 'PAYMENT_VERIFICATION', label: 'Payment Check', hint: 'Verifying online pay' },
  { key: 'ORDER_CONFIRMED', label: 'Confirmed', hint: 'Locked for preparation' },
  { key: 'PROCESSING', label: 'Preparing Gift', hint: 'Crafting & quality check' },
  { key: 'PACKING', label: 'Packing', hint: 'Luxury box & ribbon wrap' },
  { key: 'DISPATCHED', label: 'Dispatched', hint: 'Handed to delivery partner' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', hint: 'Rider on the way' },
  { key: 'DELIVERED', label: 'Delivered', hint: 'Delivered safely' },
] as const;

const STATUS_LABELS: Record<string, string> = {
  ORDER_PLACED: 'Order Placed',
  PAYMENT_VERIFICATION: 'Payment Verification',
  ORDER_CONFIRMED: 'Order Confirmed',
  PROCESSING: 'Preparing Gift',
  PACKING: 'Packing & Gift Wrapping',
  DISPATCHED: 'Dispatched',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  RETURNED: 'Returned',
};

function formatTitle(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function TrackOrderScreen({ route }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const [orderNumber, setOrderNumber] = useState(route.params?.orderNumber ?? '');
  const [phone, setPhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [tracked, setTracked] = useState<TrackedOrder | null>(null);
  const [copiedId, setCopiedId] = useState(false);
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

  async function handleCopyId(code: string) {
    try {
      const nav = (
        globalThis as {
          navigator?: { clipboard?: { writeText?: (text: string) => Promise<void> } };
        }
      ).navigator;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(code);
        setCopiedId(true);
        setTimeout(() => setCopiedId(false), 2000);
        return;
      }
    } catch {
      // Fallback alert on native if clipboard API unavailable
    }
    if (Platform.OS !== 'web') {
      Alert.alert('Order Tracking ID', code);
    }
  }

  const hasPresetOrder = Boolean(route.params?.orderNumber);
  const stages =
    tracked?.paymentMode === 'COD'
      ? ALL_STAGES.filter((s) => s.key !== 'PAYMENT_VERIFICATION')
      : ALL_STAGES;
  const currentIdx = tracked ? stages.findIndex((s) => s.key === tracked.status) : -1;
  const isTerminalIssue =
    tracked?.status === 'CANCELLED' || tracked?.status === 'RETURNED';
  const nextStage =
    !isTerminalIssue && currentIdx >= 0 && currentIdx < stages.length - 1
      ? stages[currentIdx + 1]
      : null;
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
            {/* Unified Navy Hero + Connected Stepper Tracker Card */}
            <View style={styles.trackerShell}>
              <View style={styles.heroBox}>
                <Text style={styles.heroEyebrow}>LIVE ORDER TRACKER</Text>
                <View style={styles.heroTitleRow}>
                  <Text selectable style={styles.heroOrderId}>
                    {tracked.orderNumber}
                  </Text>
                  <TouchableOpacity
                    onPress={() => void handleCopyId(tracked.orderNumber)}
                    style={styles.copyChip}
                  >
                    <Ionicons
                      name={copiedId ? 'checkmark' : 'copy-outline'}
                      size={12}
                      color={COLORS.gold400}
                    />
                    <Text style={styles.copyChipText}>{copiedId ? 'Copied' : 'Copy ID'}</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.heroBadgeRow}>
                  <View style={styles.heroDarkPill}>
                    <Text style={styles.heroDarkPillText}>
                      Total:{' '}
                      <Text style={styles.heroGoldBold}>₹{tracked.grandTotal}</Text>
                    </Text>
                  </View>
                  <View style={styles.heroDarkPill}>
                    <Text style={styles.heroDarkPillText}>
                      {tracked.paymentMode === 'COD' ? 'Cash on Delivery' : 'Online Payment'}
                      {tracked.paymentStatus ? ` · ${tracked.paymentStatus}` : ''}
                    </Text>
                  </View>
                  {tracked.scheduledDeliveryDate ? (
                    <View style={[styles.heroDarkPill, styles.heroGoldTintPill]}>
                      <Text style={styles.heroGoldTintText}>
                        Scheduled: {new Date(tracked.scheduledDeliveryDate).toLocaleDateString()}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.heroStatusRow}>
                  <View
                    style={[
                      styles.statusBadge,
                      tracked.status === 'CANCELLED' && { backgroundColor: COLORS.rose700 },
                      tracked.status === 'DELIVERED' && { backgroundColor: COLORS.emerald700 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        (tracked.status === 'CANCELLED' || tracked.status === 'DELIVERED') && {
                          color: COLORS.white,
                        },
                      ]}
                    >
                      ● {STATUS_LABELS[tracked.status] ?? tracked.status.replace(/_/g, ' ')}
                    </Text>
                  </View>
                  {nextStage ? (
                    <Text style={styles.nextStepText}>
                      Next step: <Text style={styles.heroGoldBold}>{nextStage.label}</Text>
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.stepperBody}>
                {isTerminalIssue ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>
                      {tracked.status === 'CANCELLED'
                        ? 'This order was cancelled. Any captured payment is refunded automatically.'
                        : 'This order was marked returned.'}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.stepperList}>
                    {stages.map((step, idx) => {
                      const completed = currentIdx > idx || tracked.status === 'DELIVERED';
                      const current = currentIdx === idx && tracked.status !== 'DELIVERED';
                      const isLast = idx === stages.length - 1;
                      return (
                        <View key={step.key} style={styles.stepperItem}>
                          <View style={styles.nodeCol}>
                            <View
                              style={[
                                styles.nodeCircle,
                                completed && styles.nodeCompleted,
                                current && styles.nodeCurrent,
                              ]}
                            >
                              {completed ? (
                                <Ionicons name="checkmark" size={14} color={COLORS.navy950} />
                              ) : (
                                <Text
                                  style={[
                                    styles.nodeNum,
                                    current && { color: COLORS.gold400 },
                                  ]}
                                >
                                  {idx + 1}
                                </Text>
                              )}
                            </View>
                            {!isLast ? (
                              <View
                                style={[
                                  styles.nodeConnector,
                                  completed && { backgroundColor: COLORS.gold500 },
                                ]}
                              />
                            ) : null}
                          </View>
                          <View style={styles.nodeTextCol}>
                            <Text
                              style={[
                                styles.stepLabel,
                                (completed || current) && styles.stepLabelActive,
                              ]}
                            >
                              {step.label}
                            </Text>
                            <Text style={styles.stepHint}>{step.hint}</Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {latestShipment?.awbCode ? (
                  <View style={styles.shipmentCard}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.shipmentTopRow}>
                        <View style={styles.courierBadge}>
                          <Text style={styles.courierBadgeText}>COURIER</Text>
                        </View>
                        <Text style={styles.shipmentTitle}>
                          {latestShipment.courierName ?? 'Standard'}
                        </Text>
                      </View>
                      <Text style={styles.shipmentSub}>
                        AWB: {latestShipment.awbCode} · {latestShipment.status}
                      </Text>
                    </View>
                    {latestShipment.trackingUrl ? (
                      <TouchableOpacity
                        onPress={() => void Linking.openURL(latestShipment.trackingUrl!)}
                        style={styles.courierLinkBtn}
                      >
                        <Text style={styles.courierLinkText}>Track ↗</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>

            {/* Activity Timeline Card */}
            {tracked.statusHistory && tracked.statusHistory.length > 0 ? (
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.subCardTitle}>ORDER ACTIVITY TIMELINE</Text>
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>
                      {tracked.statusHistory.length} updates
                    </Text>
                  </View>
                </View>

                <View style={styles.historyList}>
                  {tracked.statusHistory.map((h, idx) => (
                    <View key={h.id ?? `${h.toStatus}-${idx}`} style={styles.historyRow}>
                      <View style={styles.historyDot} />
                      <View style={styles.historyContent}>
                        <View style={styles.historyTopRow}>
                          <Text style={styles.historyStatus}>
                            {STATUS_LABELS[h.toStatus] ?? formatTitle(h.toStatus)}
                          </Text>
                          <Text style={styles.historyTime}>
                            {new Date(h.createdAt).toLocaleString()}
                          </Text>
                        </View>
                        {h.note ? <Text style={styles.historyNote}>{h.note}</Text> : null}
                      </View>
                    </View>
                  ))}

                  {nextStage ? (
                    <View style={styles.upNextBox}>
                      <View style={styles.upNextIcon}>
                        <Text style={styles.upNextArrow}>→</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.upNextTitle}>Up Next: {nextStage.label}</Text>
                        <Text style={styles.upNextHint}>{nextStage.hint}</Text>
                      </View>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* WhatsApp & SMS Notifications Card */}
            {tracked.notifications && tracked.notifications.length > 0 ? (
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.subCardTitle}>WHATSAPP &amp; SMS UPDATES</Text>
                  <View style={styles.autoAlertPill}>
                    <Text style={styles.autoAlertText}>Auto-Alerts On</Text>
                  </View>
                </View>
                <View style={{ gap: 8 }}>
                  {tracked.notifications.map((n) => {
                    const isWa = n.channel === 'WHATSAPP';
                    const cleanMsg = n.messageText
                      ? n.messageText
                          .replace(/Track live:\s*https?:\/\/\S+/gi, '')
                          .replace(/https?:\/\/\S+/g, '')
                          .trim()
                      : null;
                    return (
                      <View
                        key={n.id}
                        style={[styles.notifCard, isWa && styles.notifCardWa]}
                      >
                        <View style={styles.notifTopRow}>
                          <Text style={styles.notifTitle}>
                            {isWa ? 'WhatsApp' : n.channel} · {formatTitle(n.templateName)}
                          </Text>
                          <View style={styles.sentPill}>
                            <Text style={styles.sentPillText}>{n.status}</Text>
                          </View>
                        </View>
                        {cleanMsg ? <Text style={styles.notifBody}>{cleanMsg}</Text> : null}
                        <Text style={styles.historyTime}>
                          {new Date(n.createdAt).toLocaleString()}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <OrderBillCard order={tracked} lookupPhone={phone} />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  scroll: {
    padding: 14,
    gap: 14,
    paddingBottom: 34,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.navy900 },
  subCardTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: COLORS.navy900,
    letterSpacing: 0.6,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.navy900,
    backgroundColor: COLORS.cream,
  },
  btn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: { color: COLORS.gold400, fontWeight: '800', fontSize: 13 },
  trackerShell: {
    backgroundColor: COLORS.white,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  heroBox: {
    backgroundColor: COLORS.navy950,
    padding: 18,
    gap: 10,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
    color: COLORS.gold400,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  heroOrderId: {
    fontSize: 21,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 0.4,
  },
  copyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  copyChipText: { fontSize: 11, fontWeight: '800', color: COLORS.gold400 },
  heroBadgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  heroDarkPill: {
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  heroDarkPillText: { fontSize: 11, fontWeight: '700', color: COLORS.slate100 },
  heroGoldBold: { color: COLORS.gold400, fontWeight: '900' },
  heroGoldTintPill: { backgroundColor: 'rgba(234,179,8,0.18)' },
  heroGoldTintText: { fontSize: 11, fontWeight: '700', color: COLORS.gold400 },
  heroStatusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  statusBadge: {
    backgroundColor: COLORS.gold500,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  statusBadgeText: { fontSize: 12, fontWeight: '900', color: COLORS.navy950 },
  nextStepText: { fontSize: 11, color: COLORS.slate200, fontWeight: '600' },
  stepperBody: { padding: 18, gap: 14 },
  stepperList: { gap: 0 },
  stepperItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  nodeCol: { alignItems: 'center', width: 28 },
  nodeCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeCompleted: {
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.gold500,
  },
  nodeCurrent: {
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.navy900,
  },
  nodeNum: { fontSize: 11, fontWeight: '900', color: COLORS.slate400 },
  nodeConnector: {
    width: 2,
    height: 22,
    backgroundColor: COLORS.slate200,
  },
  nodeTextCol: { flex: 1, paddingTop: 2, paddingBottom: 12 },
  stepLabel: { fontSize: 13, fontWeight: '700', color: COLORS.slate400 },
  stepLabelActive: { color: COLORS.navy900, fontWeight: '800' },
  stepHint: { fontSize: 11, color: COLORS.slate500, marginTop: 1 },
  shipmentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.gold400,
    backgroundColor: COLORS.gold50,
    padding: 12,
  },
  shipmentTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  courierBadge: {
    backgroundColor: COLORS.navy900,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  courierBadgeText: { fontSize: 9, fontWeight: '900', color: COLORS.gold400 },
  shipmentTitle: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  shipmentSub: { fontSize: 11, color: COLORS.slate700 },
  courierLinkBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  courierLinkText: { fontSize: 11, fontWeight: '800', color: COLORS.gold400 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
    paddingBottom: 8,
  },
  countPill: {
    backgroundColor: COLORS.navy50,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  countPillText: { fontSize: 10, fontWeight: '800', color: COLORS.navy900 },
  historyList: { gap: 10 },
  historyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  historyDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.gold500,
    marginTop: 5,
  },
  historyContent: {
    flex: 1,
    gap: 2,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
    paddingBottom: 8,
  },
  historyTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 4,
  },
  historyStatus: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  historyNote: { fontSize: 11, color: COLORS.slate700 },
  historyTime: { fontSize: 10, color: COLORS.slate400 },
  upNextBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.gold50,
    padding: 10,
  },
  upNextIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.navy900,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upNextArrow: { color: COLORS.gold400, fontSize: 12, fontWeight: '900' },
  upNextTitle: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  upNextHint: { fontSize: 10, color: COLORS.slate700 },
  autoAlertPill: {
    backgroundColor: COLORS.emerald50,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  autoAlertText: { fontSize: 10, fontWeight: '800', color: COLORS.emerald700 },
  notifCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.cream,
    padding: 10,
    gap: 4,
  },
  notifCardWa: {
    borderColor: '#A7F3D0',
    backgroundColor: COLORS.emerald50,
  },
  notifTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  notifTitle: { fontSize: 12, fontWeight: '800', color: COLORS.navy900, flex: 1 },
  sentPill: {
    backgroundColor: '#D1FAE5',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  sentPillText: { fontSize: 9, fontWeight: '900', color: COLORS.emerald700 },
  notifBody: { fontSize: 11, color: COLORS.slate700, lineHeight: 16 },
  errorBox: {
    backgroundColor: COLORS.rose50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.rose700,
  },
  errorText: { fontSize: 12, fontWeight: '700', color: COLORS.rose700 },
});
