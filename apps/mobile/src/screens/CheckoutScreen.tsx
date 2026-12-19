import { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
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
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';
import { MOBILE_INDIAN_STATES } from '../types/catalog';

type Props = NativeStackScreenProps<RootStackParamList, 'Checkout'>;

export function CheckoutScreen({ navigation }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const items = useMobileCartStore((s) => s.items);
  const clearCart = useMobileCartStore((s) => s.clear);

  const [recipientName, setRecipientName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('Nanded');
  const [stateCode, setStateCode] = useState('27');
  const [showStatePicker, setShowStatePicker] = useState(false);
  const [pincode, setPincode] = useState('431601');
  const [paymentMode, setPaymentMode] = useState<'ONLINE' | 'COD'>('ONLINE');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    note: string;
  } | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setRecipientName((prev) => prev || user.fullName);
      setPhone((prev) => prev || user.phone?.replace(/^\+91/, '') || '');
    }
  }, [user]);

  const selectedState =
    MOBILE_INDIAN_STATES.find((s) => s.code === stateCode) ?? MOBILE_INDIAN_STATES[0]!;

  const itemsSubtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const giftWrapTotal = items.reduce(
    (sum, i) => sum + (i.giftWrapRequired ? (i.giftWrapFee ?? 49) * i.quantity : 0),
    0,
  );
  const linesTotal = itemsSubtotal + giftWrapTotal;
  const shippingFee = linesTotal === 0 || linesTotal >= 999 ? 0 : 79;
  const discountTotal = appliedCoupon?.discountAmount ?? 0;
  const grandTotal = Math.max(0, Number((linesTotal + shippingFee - discountTotal).toFixed(2)));

  async function handleApplyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (code.length < 2) {
      Alert.alert('Coupon Code', 'Enter a valid coupon code.');
      return;
    }
    const res = await mobileApiFetch<{
      coupon: { code: string };
      discountAmount: number;
      note: string;
    }>('/offers/validate', {
      method: 'POST',
      body: JSON.stringify({
        couponCode: code,
        subtotal: itemsSubtotal,
        giftWrapTotal,
      }),
    });
    if (!res.success || !res.data) {
      Alert.alert('Coupon Not Applied', formatApiError(res.error, 'Invalid coupon code.'));
      return;
    }
    setAppliedCoupon({
      code: res.data.coupon.code,
      discountAmount: res.data.discountAmount,
      note: res.data.note,
    });
    Alert.alert('Coupon Applied', res.data.note);
  }

  async function handlePlaceOrder() {
    if (!user) {
      navigation.navigate('Auth', { returnToCheckout: true });
      return;
    }
    if (recipientName.trim().length < 2) {
      Alert.alert('Name Required', 'Enter the recipient full name.');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      Alert.alert('Invalid Mobile', 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (line1.trim().length < 3 || city.trim().length < 2 || !/^[1-9]\d{5}$/.test(pincode.trim())) {
      Alert.alert(
        'Address Required',
        'Enter your full street address, city, and a valid 6-digit pincode.',
      );
      return;
    }
    if (items.length === 0) return;

    setSubmitting(true);
    try {
      const idempotencyKey = `mob-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const res = await mobileApiFetch<{ id: string; orderNumber: string; grandTotal: string }>(
        '/storefront/checkout',
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey,
            guestEmail: user.email ?? undefined,
            guestPhone: cleanPhone,
            shippingAddress: {
              label: 'Home',
              recipientName: recipientName.trim(),
              phone: cleanPhone,
              line1: line1.trim(),
              city: city.trim(),
              state: selectedState.name,
              stateCode: selectedState.code,
              pincode: pincode.trim(),
              isDefault: true,
            },
            paymentMode,
            couponCode: appliedCoupon?.code,
            notes: notes.trim() || undefined,
            items: items.map((i) => ({
              variantId: i.variantId,
              quantity: i.quantity,
              giftWrapRequired: i.giftWrapRequired,
              giftMessage: i.giftMessage,
              customNameText: i.customNameText,
            })),
          }),
        },
      );

      if (!res.success || !res.data) {
        Alert.alert('Checkout Failed', formatApiError(res.error, 'Could not place order.'));
        return;
      }

      const { id: orderId, orderNumber } = res.data;

      let upiUri: string | undefined;
      if (paymentMode === 'ONLINE') {
        const payRes = await mobileApiFetch<{ upiUri?: string }>('/payments/initiate', {
          method: 'POST',
          body: JSON.stringify({ orderId, gateway: 'UPI_DIRECT' }),
        });
        if (payRes.success && payRes.data?.upiUri) {
          upiUri = payRes.data.upiUri;
        }
      }

      clearCart();

      if (upiUri) {
        const targetUri = upiUri;
        Alert.alert(
          'Order Placed — Pay via UPI',
          `Order ${orderNumber} created (₹${grandTotal}). Complete payment using your UPI app or track your order.`,
          [
            {
              text: 'Pay via UPI App',
              onPress: () => {
                void Linking.openURL(targetUri).catch(() => {
                  Alert.alert('No UPI App', 'No UPI app found on this device.');
                });
                navigation.replace('TrackOrder', { orderNumber });
              },
            },
            {
              text: 'Track Order →',
              onPress: () => navigation.replace('TrackOrder', { orderNumber }),
            },
          ],
        );
      } else {
        Alert.alert(
          'Order Placed!',
          `Order ${orderNumber} confirmed with live WhatsApp & SMS alerts.`,
          [
            {
              text: 'Track Order →',
              onPress: () => navigation.replace('TrackOrder', { orderNumber }),
            },
          ],
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {!user ? (
          <View style={styles.authGate}>
            <Text style={styles.authGateTitle}>Sign In Required Before Checkout</Text>
            <Text style={styles.authGateSub}>
              Sign in or create an account so your orders stay saved for live WhatsApp/SMS tracking.
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Auth', { returnToCheckout: true })}
              style={styles.authBtn}
            >
              <Text style={styles.authBtnText}>Sign In / Register →</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Delivery Address</Text>
          <TextInput
            placeholder="Recipient Full Name *"
            value={recipientName}
            onChangeText={setRecipientName}
            style={styles.input}
          />
          <TextInput
            placeholder="10-digit Indian Mobile Number *"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            maxLength={10}
            style={styles.input}
          />
          <TextInput
            placeholder="House No, Street, Area *"
            value={line1}
            onChangeText={setLine1}
            style={styles.input}
          />
          <View style={styles.row}>
            <TextInput
              placeholder="City *"
              value={city}
              onChangeText={setCity}
              style={[styles.input, { flex: 1 }]}
            />
            <TextInput
              placeholder="Pincode *"
              value={pincode}
              onChangeText={setPincode}
              keyboardType="number-pad"
              maxLength={6}
              style={[styles.input, { width: 110 }]}
            />
          </View>
          <TouchableOpacity
            onPress={() => setShowStatePicker(true)}
            style={styles.stateSelector}
          >
            <Text style={styles.stateLabel}>State (GST):</Text>
            <Text style={styles.stateValue}>
              {selectedState.name} ({selectedState.code}) ▾
            </Text>
          </TouchableOpacity>
          <TextInput
            placeholder="Delivery Instructions (Optional)"
            value={notes}
            onChangeText={setNotes}
            style={styles.input}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Promo / Spinner Coupon</Text>
          <View style={styles.row}>
            <TextInput
              placeholder="Enter coupon code (e.g. GIFT5)"
              value={couponInput}
              onChangeText={setCouponInput}
              autoCapitalize="characters"
              style={[styles.input, { flex: 1 }]}
            />
            <TouchableOpacity onPress={() => void handleApplyCoupon()} style={styles.applyBtn}>
              <Text style={styles.applyBtnText}>Apply</Text>
            </TouchableOpacity>
          </View>
          {appliedCoupon ? (
            <View style={styles.couponBanner}>
              <Text style={styles.couponText}>{appliedCoupon.note}</Text>
              <TouchableOpacity onPress={() => setAppliedCoupon(null)}>
                <Text style={styles.removeCoupon}>Remove</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payment Mode</Text>
          <View style={styles.payRow}>
            {(['ONLINE', 'COD'] as const).map((mode) => (
              <TouchableOpacity
                key={mode}
                onPress={() => setPaymentMode(mode)}
                style={[styles.payBtn, paymentMode === mode && styles.payBtnActive]}
              >
                <Text style={[styles.payText, paymentMode === mode && styles.payTextActive]}>
                  {mode === 'ONLINE' ? 'UPI / Online Pay' : 'Cash on Delivery'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order Summary ({items.length} items)</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Items Subtotal</Text>
            <Text style={styles.summaryVal}>₹{itemsSubtotal}</Text>
          </View>
          {giftWrapTotal > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Gift Wrapping</Text>
              <Text style={styles.summaryVal}>₹{giftWrapTotal}</Text>
            </View>
          ) : null}
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Delivery Fee</Text>
            <Text style={styles.summaryVal}>
              {shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}
            </Text>
          </View>
          {discountTotal > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: COLORS.emerald700 }]}>
                Coupon Discount
              </Text>
              <Text style={[styles.summaryVal, { color: COLORS.emerald700 }]}>
                −₹{discountTotal}
              </Text>
            </View>
          ) : null}
          <Text style={styles.total}>Payable Total: ₹{grandTotal}</Text>
          <TouchableOpacity
            onPress={() => void handlePlaceOrder()}
            disabled={submitting || items.length === 0}
            style={[styles.placeBtn, (submitting || items.length === 0) && { opacity: 0.5 }]}
          >
            <Text style={styles.placeBtnText}>
              {submitting ? 'Placing Order...' : `Confirm Order · ₹${grandTotal} →`}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal
        visible={showStatePicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowStatePicker(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select Delivery State</Text>
            <ScrollView style={{ maxHeight: 340 }}>
              {MOBILE_INDIAN_STATES.map((st) => (
                <TouchableOpacity
                  key={st.code}
                  onPress={() => {
                    setStateCode(st.code);
                    setShowStatePicker(false);
                  }}
                  style={[
                    styles.stateOption,
                    st.code === stateCode && styles.stateOptionActive,
                  ]}
                >
                  <Text style={styles.stateOptionText}>
                    {st.name} (GST {st.code})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              onPress={() => setShowStatePicker(false)}
              style={styles.modalCloseBtn}
            >
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  scroll: { padding: 14, gap: 14, paddingBottom: 32 },
  authGate: {
    backgroundColor: COLORS.gold50,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    borderRadius: 14,
    padding: 14,
  },
  authGateTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  authGateSub: { fontSize: 12, color: COLORS.slate700, marginTop: 4 },
  authBtn: {
    marginTop: 10,
    backgroundColor: COLORS.navy900,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  authBtnText: { color: COLORS.gold400, fontWeight: '800', fontSize: 13 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: COLORS.cream,
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  stateSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: COLORS.cream,
  },
  stateLabel: { fontSize: 12, color: COLORS.slate500, fontWeight: '600' },
  stateValue: { fontSize: 13, color: COLORS.navy900, fontWeight: '700' },
  applyBtn: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  applyBtnText: { color: COLORS.gold400, fontWeight: '800', fontSize: 13 },
  couponBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.emerald50,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  couponText: { fontSize: 12, color: COLORS.emerald700, fontWeight: '700', flex: 1 },
  removeCoupon: { fontSize: 12, color: COLORS.rose700, fontWeight: '700', marginLeft: 8 },
  payRow: { flexDirection: 'row', gap: 8 },
  payBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  payBtnActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  payText: { fontSize: 12, fontWeight: '700', color: COLORS.navy900, textAlign: 'center' },
  payTextActive: { color: COLORS.gold400 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { fontSize: 13, color: COLORS.slate500 },
  summaryVal: { fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  total: { fontSize: 18, fontWeight: '900', color: COLORS.navy900, marginTop: 4 },
  placeBtn: {
    backgroundColor: COLORS.gold500,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  placeBtnText: { color: COLORS.navy950, fontSize: 14, fontWeight: '900' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7,19,39,0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    gap: 10,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy900 },
  stateOption: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  stateOptionActive: { backgroundColor: COLORS.gold50 },
  stateOptionText: { fontSize: 13, fontWeight: '600', color: COLORS.navy900 },
  modalCloseBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
  modalCloseText: { color: COLORS.gold400, fontWeight: '800' },
});
