import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatApiError, mobileApiFetch } from '../lib/api';
import { AddressLocationPicker, AddressTypeChips } from '../components/AddressLocationPicker';
import { OrderBillCard, type BillOrderSummary } from '../components/OrderBillCard';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';
import { MOBILE_INDIAN_STATES } from '../types/catalog';

type Props = NativeStackScreenProps<RootStackParamList, 'Checkout'>;

const LAST_ADDRESS_KEY = 'gso_mobile_last_address';

interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  isDefault: boolean;
}

interface ConfirmedOrderInfo {
  orderId: string;
  orderNumber: string;
  status: string;
  grandTotal: string | number;
  paymentMode: 'ONLINE' | 'COD';
  phone: string;
  trackingUrl?: string;
  upiUri?: string;
  notifications: Array<{ channel: string; status: string; messageText?: string | null }>;
  billOrder: BillOrderSummary;
}

export function CheckoutScreen({ navigation }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const items = useMobileCartStore((s) => s.items);
  const storeCouponCode = useMobileCartStore((s) => s.appliedCouponCode);
  const setStoreCouponCode = useMobileCartStore((s) => s.setAppliedCouponCode);
  const setSpinModalOpen = useMobileCartStore((s) => s.setSpinModalOpen);
  const clearCart = useMobileCartStore((s) => s.clear);

  const [addressLabel, setAddressLabel] = useState('Home');
  const [recipientName, setRecipientName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [pinnedCoords, setPinnedCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [city, setCity] = useState('Nanded');
  const [stateCode, setStateCode] = useState('27');
  const [showStatePicker, setShowStatePicker] = useState(false);
  const [pincode, setPincode] = useState('431601');
  const [paymentMode, setPaymentMode] = useState<'ONLINE' | 'COD'>('ONLINE');
  const [couponInput, setCouponInput] = useState(storeCouponCode ?? '');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    note: string;
  } | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  );
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrderInfo | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');

  function showAlert(title: string, message: string, type: 'error' | 'success' = 'error') {
    setFeedback({ type, text: message });
    if (Platform.OS !== 'web') {
      Alert.alert(title, message);
    }
  }

  const applyAddressToForm = useCallback((addr: Partial<SavedAddress>) => {
    if (addr.label) setAddressLabel(addr.label);
    if (addr.recipientName) setRecipientName(addr.recipientName);
    if (addr.phone) setPhone(addr.phone.replace(/^\+91/, ''));
    if (addr.line1) setLine1(addr.line1);
    setLine2(addr.line2 ?? '');
    if (addr.city) setCity(addr.city);
    if (addr.stateCode) setStateCode(addr.stateCode);
    if (addr.pincode) setPincode(addr.pincode);
  }, []);

  useEffect(() => {
    if (user) {
      setRecipientName((prev) => prev || user.fullName);
      setPhone((prev) => prev || user.phone?.replace(/^\+91/, '') || '');
    } else {
      setAddressLabel('Home');
      setRecipientName('');
      setPhone('');
      setLine1('');
      setLine2('');
      setPinnedCoords(null);
      setCity('Nanded');
      setStateCode('27');
      setPincode('431601');
      setSavedAddresses([]);
      setSelectedAddressId('new');
      setNotes('');
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    async function loadSavedAddresses() {
      if (!user) return;
      const res = await mobileApiFetch<SavedAddress[]>('/storefront/addresses');
      if (!active) return;
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        setSavedAddresses(res.data);
        const preferred = res.data.find((a) => a.isDefault) ?? res.data[0]!;
        setSelectedAddressId(preferred.id);
        applyAddressToForm(preferred);
        return;
      }
      try {
        const cached = await AsyncStorage.getItem(LAST_ADDRESS_KEY);
        if (!active || !cached) return;
        const parsed = JSON.parse(cached) as Partial<SavedAddress>;
        applyAddressToForm(parsed);
      } catch {
        // Ignore malformed local cache
      }
    }
    void loadSavedAddresses();
    return () => {
      active = false;
    };
  }, [user, applyAddressToForm]);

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

  const validateAndApplyCoupon = useCallback(
    async (rawCode: string, silent = false) => {
      if (!silent) setFeedback(null);
      const code = rawCode.trim().toUpperCase();
      if (code.length < 2) {
        if (!silent) showAlert('Coupon Code', 'Enter a valid coupon code.');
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
        if (!silent) {
          showAlert('Coupon Not Applied', formatApiError(res.error, 'Invalid coupon code.'));
        }
        return;
      }
      setAppliedCoupon({
        code: res.data.coupon.code,
        discountAmount: res.data.discountAmount,
        note: res.data.note,
      });
      setCouponInput(res.data.coupon.code);
      setStoreCouponCode(res.data.coupon.code);
      if (!silent) showAlert('Coupon Applied', res.data.note, 'success');
    },
    [itemsSubtotal, giftWrapTotal, setStoreCouponCode],
  );

  useEffect(() => {
    if (storeCouponCode && items.length > 0 && appliedCoupon?.code !== storeCouponCode) {
      setCouponInput(storeCouponCode);
      void validateAndApplyCoupon(storeCouponCode, true);
    }
  }, [storeCouponCode, items.length, appliedCoupon?.code, validateAndApplyCoupon]);

  async function handleApplyCoupon() {
    await validateAndApplyCoupon(couponInput, false);
  }

  async function handlePlaceOrder() {
    setFeedback(null);
    if (!user) {
      navigation.navigate('Auth', { returnToCheckout: true });
      return;
    }
    if (recipientName.trim().length < 2) {
      showAlert('Name Required', 'Enter the recipient full name.');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      showAlert('Invalid Mobile', 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (line1.trim().length < 3 || city.trim().length < 2 || !/^[1-9]\d{5}$/.test(pincode.trim())) {
      showAlert(
        'Address Required',
        'Enter your full street address, city, and a valid 6-digit pincode.',
      );
      return;
    }
    if (items.length === 0) return;

    setSubmitting(true);
    try {
      const idempotencyKey = `mob-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const res = await mobileApiFetch<
        BillOrderSummary & {
          id: string;
          orderNumber: string;
          status?: string;
          grandTotal: string | number;
          trackingUrl?: string;
          notifications?: Array<{ channel: string; status: string; messageText?: string | null }>;
        }
      >(
        '/storefront/checkout',
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey,
            guestEmail: user.email ?? undefined,
            guestPhone: cleanPhone,
            shippingAddress: {
              label: addressLabel || 'Home',
              recipientName: recipientName.trim(),
              phone: cleanPhone,
              line1: line1.trim(),
              line2: line2.trim() || undefined,
              city: city.trim(),
              state: selectedState.name,
              stateCode: selectedState.code,
              pincode: pincode.trim(),
              isDefault: true,
            },
            paymentMode,
            couponCode: appliedCoupon?.code,
            notes: (() => {
              const baseNote = notes.trim();
              const mapNote = pinnedCoords
                ? `Map Pin: https://maps.google.com/?q=${pinnedCoords.lat.toFixed(5)},${pinnedCoords.lon.toFixed(5)}`
                : '';
              const combined = [baseNote, mapNote].filter(Boolean).join(' | ');
              return combined ? combined.slice(0, 300) : undefined;
            })(),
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
        showAlert('Checkout Failed', formatApiError(res.error, 'Could not place order.'));
        return;
      }

      const {
        id: orderId,
        orderNumber,
        status: orderStatus,
        grandTotal: serverGrandTotal,
        trackingUrl,
        notifications,
      } = res.data;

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
      void AsyncStorage.setItem(
        LAST_ADDRESS_KEY,
        JSON.stringify({
          label: addressLabel || 'Home',
          recipientName: recipientName.trim(),
          phone: cleanPhone,
          line1: line1.trim(),
          line2: line2.trim() || undefined,
          city: city.trim(),
          state: selectedState.name,
          stateCode: selectedState.code,
          pincode: pincode.trim(),
        }),
      );
      setConfirmedOrder({
        orderId,
        orderNumber,
        status: orderStatus ?? (paymentMode === 'COD' ? 'ORDER_CONFIRMED' : 'PAYMENT_VERIFICATION'),
        grandTotal: serverGrandTotal ?? grandTotal,
        paymentMode,
        phone: cleanPhone,
        trackingUrl,
        upiUri,
        notifications: notifications ?? [],
        billOrder: {
          ...res.data,
          orderNumber,
          status: orderStatus ?? (paymentMode === 'COD' ? 'ORDER_CONFIRMED' : 'PAYMENT_VERIFICATION'),
          paymentMode,
          grandTotal: serverGrandTotal ?? grandTotal,
          subtotal: res.data.subtotal ?? itemsSubtotal,
          giftWrapTotal: res.data.giftWrapTotal ?? giftWrapTotal,
          shippingFee: res.data.shippingFee ?? shippingFee,
          discountTotal: res.data.discountTotal ?? discountTotal,
          couponCode: res.data.couponCode ?? appliedCoupon?.code ?? null,
          guestPhone: cleanPhone,
          shippingAddress: res.data.shippingAddress ?? {
            recipientName: recipientName.trim(),
            phone: cleanPhone,
            line1: line1.trim(),
            line2: line2.trim() || undefined,
            city: city.trim(),
            state: selectedState.name,
            pincode: pincode.trim(),
          },
        },
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyOrderId(orderNumber: string) {
    try {
      const nav = (globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } })
        .navigator;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(orderNumber);
        setCopiedId(true);
        setTimeout(() => setCopiedId(false), 2500);
        return;
      }
    } catch {
      // Fallback below
    }
    showAlert('Order Tracking ID', `Your Tracking ID is ${orderNumber}`, 'success');
  }

  if (confirmedOrder) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.successCard}>
            <View style={styles.successBadge}>
              <Text style={styles.successBadgeText}>
                {confirmedOrder.status.replace(/_/g, ' ')}
              </Text>
            </View>
            <Text style={styles.successTitle}>Order Placed Successfully!</Text>
            <Text style={styles.successSub}>
              Thank you for shopping with GiftSolutionOnline. Save your Order / Tracking ID below
              to follow live updates.
            </Text>

            <View style={styles.trackingBox}>
              <Text style={styles.trackingLabel}>ORDER / TRACKING ID</Text>
              <Text selectable style={styles.trackingId}>
                {confirmedOrder.orderNumber}
              </Text>
              <TouchableOpacity
                onPress={() => void handleCopyOrderId(confirmedOrder.orderNumber)}
                style={styles.copyBtn}
              >
                <Text style={styles.copyBtnText}>
                  {copiedId ? 'Copied Tracking ID ✓' : 'Copy Tracking ID'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.detailsBox}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Payable Total</Text>
                <Text style={styles.summaryVal}>₹{confirmedOrder.grandTotal}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Payment Mode</Text>
                <Text style={styles.summaryVal}>
                  {confirmedOrder.paymentMode === 'ONLINE' ? 'UPI / Online Pay' : 'Cash on Delivery'}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Updates Sent To</Text>
                <Text style={styles.summaryVal}>+91 {confirmedOrder.phone}</Text>
              </View>
            </View>

            {confirmedOrder.notifications.length > 0 ? (
              <View style={styles.notifBox}>
                <Text style={styles.notifTitle}>WhatsApp & SMS Confirmation</Text>
                {confirmedOrder.notifications.map((n, idx) => (
                  <Text key={`${n.channel}-${idx}`} style={styles.notifItem}>
                    • {n.channel}: {n.status}
                  </Text>
                ))}
              </View>
            ) : null}

            <OrderBillCard order={confirmedOrder.billOrder} lookupPhone={confirmedOrder.phone} />

            {feedback ? (
              <View
                style={[
                  styles.feedbackBox,
                  feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    feedback.type === 'success'
                      ? styles.feedbackTextSuccess
                      : styles.feedbackTextError,
                  ]}
                >
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            <View style={styles.successActions}>
              {confirmedOrder.upiUri ? (
                <TouchableOpacity
                  onPress={() => {
                    const targetUri = confirmedOrder.upiUri;
                    if (!targetUri) return;
                    void Linking.openURL(targetUri).catch(() => {
                      showAlert(
                        'UPI App Unavailable',
                        'No UPI app could be opened on this device/browser. You can complete payment from your mobile UPI app.',
                      );
                    });
                  }}
                  style={styles.upiBtn}
                >
                  <Text style={styles.upiBtnText}>Pay Now via UPI App →</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                onPress={() =>
                  navigation.replace('TrackOrder', { orderNumber: confirmedOrder.orderNumber })
                }
                style={styles.trackPrimaryBtn}
              >
                <Text style={styles.trackPrimaryBtnText}>Track Order Live →</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => navigation.replace('Orders')}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>View My Orders</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => navigation.navigate('MainTabs', { screen: 'ShopTab' })}
                style={styles.linkBtn}
              >
                <Text style={styles.linkBtnText}>Continue Shopping</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.authGate}>
            <Text style={styles.authGateTitle}>Sign In Required Before Checkout</Text>
            <Text style={styles.authGateSub}>
              Your bag ({items.length} {items.length === 1 ? 'item' : 'items'}) is safely saved.
              Sign in or create an account to enter your delivery address, view offers, and receive
              live WhatsApp/SMS tracking &amp; GST bills.
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Auth', { returnToCheckout: true })}
              style={styles.authBtn}
            >
              <Text style={styles.authBtnText}>Sign In / Register →</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.linkBtn}
            >
              <Text style={styles.linkBtnText}>← Back to Bag</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Amazon-Style Checkout Progress Header */}
        <View style={styles.progressBar}>
          <View style={styles.progressStep}>
            <View style={[styles.stepDot, styles.stepDotActive]}>
              <Text style={styles.stepDotTextActive}>1</Text>
            </View>
            <Text style={styles.stepLabelActive}>Address</Text>
          </View>
          <View style={styles.stepLine} />
          <View style={styles.progressStep}>
            <View style={[styles.stepDot, styles.stepDotActive]}>
              <Text style={styles.stepDotTextActive}>2</Text>
            </View>
            <Text style={styles.stepLabelActive}>Payment</Text>
          </View>
          <View style={styles.stepLine} />
          <View style={styles.progressStep}>
            <View style={styles.stepDot}>
              <Text style={styles.stepDotText}>3</Text>
            </View>
            <Text style={styles.stepLabel}>Confirm</Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.couponHeaderRow}>
            <View style={styles.stepBadgeRow}>
              <View style={styles.stepPill}>
                <Text style={styles.stepPillText}>STEP 1</Text>
              </View>
              <Text style={styles.cardTitle}>Delivery Address</Text>
            </View>
            {savedAddresses.length > 0 ? (
              <Text style={styles.savedHint}>Auto-filled from your account</Text>
            ) : null}
          </View>

          {savedAddresses.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {savedAddresses.map((addr) => {
                const active = selectedAddressId === addr.id;
                return (
                  <TouchableOpacity
                    key={addr.id}
                    onPress={() => {
                      setSelectedAddressId(addr.id);
                      applyAddressToForm(addr);
                    }}
                    style={[styles.addrChip, active && styles.addrChipActive]}
                  >
                    <Text style={[styles.addrChipTitle, active && { color: COLORS.navy950 }]}>
                      {addr.label} {addr.isDefault ? '· Default' : ''}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.addrChipSub, active && { color: COLORS.navy900 }]}
                    >
                      {addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                onPress={() => {
                  setSelectedAddressId('new');
                  setLine1('');
                  setLine2('');
                  setPinnedCoords(null);
                }}
                style={[styles.addrChip, selectedAddressId === 'new' && styles.addrChipActive]}
              >
                <Text
                  style={[
                    styles.addrChipTitle,
                    selectedAddressId === 'new' && { color: COLORS.navy950 },
                  ]}
                >
                  + New Address
                </Text>
                <Text
                  style={[
                    styles.addrChipSub,
                    selectedAddressId === 'new' && { color: COLORS.navy900 },
                  ]}
                >
                  Enter different location
                </Text>
              </TouchableOpacity>
            </ScrollView>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Save Address As</Text>
            <AddressTypeChips value={addressLabel} onChange={setAddressLabel} />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Recipient Full Name *</Text>
            <TextInput
              placeholder="Recipient Full Name *"
              value={recipientName}
              onChangeText={setRecipientName}
              style={styles.input}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>10-digit Mobile Number *</Text>
            <TextInput
              placeholder="10-digit Indian Mobile Number *"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={10}
              style={styles.input}
            />
          </View>

          <AddressLocationPicker
            currentLine1={line1}
            currentLine2={line2}
            currentCity={city}
            currentPincode={pincode}
            onApplyAddress={(resolved) => {
              if (resolved.line1) setLine1(resolved.line1);
              if (resolved.line2) setLine2(resolved.line2);
              if (resolved.city) setCity(resolved.city);
              if (resolved.pincode) setPincode(resolved.pincode);
              if (resolved.stateCode) setStateCode(resolved.stateCode);
              if (resolved.lat !== undefined && resolved.lon !== undefined) {
                setPinnedCoords({ lat: resolved.lat, lon: resolved.lon });
              }
              setSelectedAddressId('new');
            }}
          />

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>House / Flat / Shop / Building No. *</Text>
            <TextInput
              placeholder="e.g. Flat 204, Sai Residency *"
              value={line1}
              onChangeText={setLine1}
              style={styles.input}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Street, Colony &amp; Nearby Landmark (Optional)</Text>
            <TextInput
              placeholder="e.g. Near Hanuman Mandir, Vazirabad"
              value={line2}
              onChangeText={setLine2}
              style={styles.input}
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={styles.fieldLabel}>City *</Text>
              <TextInput
                placeholder="City *"
                value={city}
                onChangeText={setCity}
                style={styles.input}
              />
            </View>
            <View style={[styles.fieldGroup, { width: 140 }]}>
              <Text style={styles.fieldLabel}>Pincode *</Text>
              <TextInput
                placeholder="Pincode *"
                value={pincode}
                onChangeText={setPincode}
                keyboardType="number-pad"
                maxLength={6}
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>State *</Text>
            <TouchableOpacity
              onPress={() => setShowStatePicker(true)}
              style={styles.stateSelector}
            >
              <Text style={styles.stateValue}>{selectedState.name}</Text>
              <Text style={styles.stateLabel}>Change ▾</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Delivery Instructions (Optional)</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.noteChipRow}
            >
              {[
                'Call before arriving',
                'Surprise gift (call me first)',
                'Leave at security / gate',
                'Evening delivery (5–8 PM)',
              ].map((preset) => {
                const selected = notes.includes(preset);
                return (
                  <TouchableOpacity
                    key={preset}
                    onPress={() =>
                      setNotes((prev) =>
                        prev.includes(preset)
                          ? prev
                          : prev.trim()
                            ? `${prev.trim()}, ${preset}`
                            : preset,
                      )
                    }
                    style={[styles.noteChip, selected && styles.noteChipActive]}
                  >
                    <Text style={[styles.noteChipText, selected && styles.noteChipTextActive]}>
                      + {preset}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TextInput
              placeholder="Gate code, floor, or surprise delivery timing..."
              value={notes}
              onChangeText={setNotes}
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.couponHeaderRow}>
            <View style={styles.stepBadgeRow}>
              <View style={styles.stepPill}>
                <Text style={styles.stepPillText}>STEP 2</Text>
              </View>
              <Text style={styles.cardTitle}>Promo / Spinner Coupon</Text>
            </View>
            <TouchableOpacity
              onPress={() => setSpinModalOpen(true)}
              style={styles.spinInlineBtn}
            >
              <Text style={styles.spinInlineBtnText}>Spin &amp; Win →</Text>
            </TouchableOpacity>
          </View>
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
              <TouchableOpacity
                onPress={() => {
                  setAppliedCoupon(null);
                  setStoreCouponCode(null);
                }}
              >
                <Text style={styles.removeCoupon}>Remove</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <View style={styles.stepBadgeRow}>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>STEP 3</Text>
            </View>
            <Text style={styles.cardTitle}>Payment Mode</Text>
          </View>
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
          {feedback ? (
            <View
              style={[
                styles.feedbackBox,
                feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
              ]}
            >
              <Text
                style={[
                  styles.feedbackText,
                  feedback.type === 'success'
                    ? styles.feedbackTextSuccess
                    : styles.feedbackTextError,
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          ) : null}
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
                  <Text style={styles.stateOptionText}>{st.name}</Text>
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
  scroll: {
    padding: 16,
    gap: 14,
    paddingBottom: 36,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  fieldGroup: { gap: 4 },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.slate700,
    marginLeft: 2,
  },
  savedHint: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.emerald700,
  },
  addrChip: {
    backgroundColor: COLORS.cream,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    maxWidth: 220,
  },
  addrChipActive: {
    backgroundColor: COLORS.gold400,
    borderColor: COLORS.gold600,
  },
  addrChipTitle: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  addrChipSub: { fontSize: 11, color: COLORS.slate500, marginTop: 1 },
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
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  progressBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.navy900,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  progressStep: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.navy800,
    borderWidth: 1,
    borderColor: COLORS.navy700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: { backgroundColor: COLORS.gold500, borderColor: COLORS.gold400 },
  stepDotText: { fontSize: 11, fontWeight: '800', color: COLORS.navy100 },
  stepDotTextActive: { fontSize: 11, fontWeight: '900', color: COLORS.navy950 },
  stepLabel: { fontSize: 11, fontWeight: '700', color: COLORS.navy100 },
  stepLabelActive: { fontSize: 11, fontWeight: '800', color: COLORS.gold400 },
  stepLine: { flex: 1, height: 1, backgroundColor: 'rgba(234, 179, 8, 0.35)', marginHorizontal: 8 },
  stepBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepPill: {
    backgroundColor: COLORS.gold50,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  stepPillText: { fontSize: 9, fontWeight: '900', color: COLORS.gold700 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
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
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  noteChipRow: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  noteChip: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.cream,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  noteChipActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.gold500,
  },
  noteChipText: { fontSize: 10, fontWeight: '700', color: COLORS.navy900 },
  noteChipTextActive: { color: COLORS.gold400 },
  stateSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 40,
    backgroundColor: COLORS.cream,
  },
  stateLabel: { fontSize: 12, color: COLORS.slate500, fontWeight: '600' },
  stateValue: { fontSize: 13, color: COLORS.navy900, fontWeight: '600' },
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
  feedbackBox: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  feedbackError: {
    backgroundColor: COLORS.rose50,
    borderColor: COLORS.rose700,
  },
  feedbackSuccess: {
    backgroundColor: COLORS.emerald50,
    borderColor: COLORS.emerald700,
  },
  feedbackText: { fontSize: 12, fontWeight: '700' },
  feedbackTextError: { color: COLORS.rose700 },
  feedbackTextSuccess: { color: COLORS.emerald700 },
  successCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.emerald700,
    gap: 14,
  },
  successBadge: {
    alignSelf: 'center',
    backgroundColor: COLORS.emerald50,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: COLORS.emerald700,
  },
  successBadgeText: {
    color: COLORS.emerald700,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.navy900,
    textAlign: 'center',
  },
  successSub: {
    fontSize: 13,
    color: COLORS.slate700,
    textAlign: 'center',
    lineHeight: 19,
  },
  trackingBox: {
    backgroundColor: COLORS.navy900,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 6,
  },
  trackingLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.gold400,
    letterSpacing: 1,
  },
  trackingId: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 0.8,
  },
  copyBtn: {
    marginTop: 4,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  copyBtnText: {
    color: COLORS.gold400,
    fontSize: 12,
    fontWeight: '700',
  },
  detailsBox: {
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  notifBox: {
    backgroundColor: COLORS.gold50,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    gap: 4,
  },
  notifTitle: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  notifItem: { fontSize: 12, color: COLORS.slate700 },
  successActions: { gap: 10, marginTop: 4 },
  upiBtn: {
    backgroundColor: COLORS.emerald700,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  upiBtnText: { color: COLORS.white, fontSize: 14, fontWeight: '800' },
  trackPrimaryBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  trackPrimaryBtnText: { color: COLORS.gold400, fontSize: 14, fontWeight: '900' },
  secondaryBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: COLORS.navy950, fontSize: 14, fontWeight: '800' },
  linkBtn: { paddingVertical: 8, alignItems: 'center' },
  linkBtnText: { color: COLORS.navy900, fontSize: 13, fontWeight: '700' },
  couponHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  spinInlineBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  spinInlineBtnText: { color: COLORS.gold400, fontSize: 11, fontWeight: '800' },
});
