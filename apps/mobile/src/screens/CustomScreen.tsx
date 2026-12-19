import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import type { CustomerTabParamList, RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';
import { getProductAvailableQty, type MobileProduct } from '../types/catalog';

type Props = CompositeScreenProps<
  BottomTabScreenProps<CustomerTabParamList, 'CustomTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

interface QuoteItem {
  id: string;
  quoteNumber: string;
  recipientType: string;
  contactPhone?: string;
  deliveryAddress?: string;
  status: 'PENDING_QUOTE' | 'QUOTED_APPROVED' | 'CONVERTED_TO_ORDER' | 'REJECTED';
  approvedAmount: string | null;
  referenceImageUrls: string[];
  adminEstimateNote: string | null;
  order?: { id: string; orderNumber: string; status: string } | null;
}

const SETUP_TIERS = [
  { id: 'SIMPLE', label: 'Simple Room Setup (~₹499)' },
  { id: 'THEME', label: 'Balloon Arch + Backdrop (~₹1,299)' },
  { id: 'GRAND', label: 'Grand Event Setup (~₹2,499+)' },
] as const;

export function CustomScreen({ navigation, route }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const addItem = useMobileCartStore((s) => s.addItem);

  const [mode, setMode] = useState<'hamper' | 'quote' | 'party'>(
    route.params?.initialMode === 'party' ? 'party' : 'hamper',
  );
  const [products, setProducts] = useState<MobileProduct[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [recipient, setRecipient] = useState('Wife / Anniversary Surprise');
  const [cardMessage, setCardMessage] = useState('');
  const [includeResin, setIncludeResin] = useState(true);

  // Bespoke quote state
  const [refImages, setRefImages] = useState<string[]>([]);
  const [instagramUrl, setInstagramUrl] = useState('');
  const [quotePhone, setQuotePhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [quoteAddress, setQuoteAddress] = useState('Nanded, Maharashtra');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [myQuotes, setMyQuotes] = useState<QuoteItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  // Party setup state
  const [eventTime, setEventTime] = useState('6:00 PM');
  const [setupTier, setSetupTier] = useState<'SIMPLE' | 'THEME' | 'GRAND'>('THEME');
  const [venue, setVenue] = useState('');

  useEffect(() => {
    if (route.params?.initialMode === 'party') setMode('party');
    else if (route.params?.initialMode === 'hamper') setMode('hamper');
  }, [route.params]);

  useEffect(() => {
    if (user?.phone) {
      setQuotePhone((prev) => prev || user.phone!.replace(/^\+91/, ''));
    }
  }, [user?.phone]);

  const loadProductsAndQuotes = useCallback(async () => {
    const prodRes = await mobileApiFetch<MobileProduct[]>('/catalog/products?status=ACTIVE&limit=40');
    if (prodRes.success && prodRes.data) setProducts(prodRes.data);
    if (useMobileAuthStore.getState().accessToken) {
      const qRes = await mobileApiFetch<QuoteItem[]>('/storefront/custom-quotes');
      if (qRes.success && qRes.data) {
        setMyQuotes(qRes.data.filter((q) => q.status !== 'CONVERTED_TO_ORDER'));
      }
    } else {
      setMyQuotes([]);
    }
  }, []);

  useEffect(() => {
    void loadProductsAndQuotes();
  }, [loadProductsAndQuotes, user]);

  const stocked = products.filter((p) => p.variants?.length > 0 && getProductAvailableQty(p) > 0);
  const toggleSelect = (variantId: string) =>
    setSelectedIds((prev) =>
      prev.includes(variantId) ? prev.filter((id) => id !== variantId) : [...prev, variantId],
    );

  function handleAddHamperToCart() {
    const chosen = stocked.filter((p) => p.variants[0] && selectedIds.includes(p.variants[0].id));
    if (chosen.length === 0) {
      Alert.alert('Select Items', 'Choose at least one stocked gift to combine into your hamper.');
      return;
    }
    chosen.forEach((p, idx) => {
      const v = p.variants[0];
      if (!v) return;
      addItem({
        variantId: v.id,
        productName: p.name,
        variantName: v.variantName,
        sku: v.sku,
        unitPrice: Number(v.discountPrice ?? v.sellingPrice),
        quantity: 1,
        giftWrapRequired: idx === 0,
        giftMessage:
          idx === 0
            ? `[Custom Hamper · ${recipient}${includeResin ? ' · 1-Day Resin/Handmade Pre-Book' : ''}] ${cardMessage}`
            : undefined,
        imageUrl: resolveMediaUrl(p.images?.[0]?.url) ?? undefined,
      });
    });
    Alert.alert('Added Custom Hamper', `${chosen.length} combined items added to bag!`, [
      { text: 'OK' },
      { text: 'View Cart', onPress: () => navigation.navigate('CartTab') },
    ]);
  }

  async function handlePickQuoteImage() {
    if (!user) {
      Alert.alert('Sign In Required', 'Please sign in before uploading custom hamper photos.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign In', onPress: () => navigation.navigate('Auth', undefined) },
      ]);
      return;
    }
    if (refImages.length >= 5) {
      Alert.alert('Limit Reached', 'You can attach up to 5 reference photos.');
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Allow photo library access to pick reference photos.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      base64: true,
      quality: 0.7,
    });
    if (picked.canceled || !picked.assets[0]?.base64) return;
    const asset = picked.assets[0];
    const mime = asset.mimeType ?? 'image/jpeg';
    const dataUrl = `data:${mime};base64,${asset.base64}`;
    setSubmitting(true);
    try {
      const res = await mobileApiFetch<{ url: string }>('/storefront/custom-quotes/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      if (res.success && res.data) {
        setRefImages((prev) => [...prev.slice(0, 4), res.data!.url]);
      } else {
        Alert.alert(
          'Upload Failed',
          formatApiError(res.error, 'Could not upload reference photo.'),
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitQuote() {
    if (!user) {
      navigation.navigate('Auth', undefined);
      return;
    }
    const cleanPhone = quotePhone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      Alert.alert('Invalid Phone', 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (quoteAddress.trim().length < 5) {
      Alert.alert('Address Required', 'Enter your delivery area or full address (min 5 chars).');
      return;
    }
    const trimmedInsta = instagramUrl.trim();
    if (trimmedInsta && !/^https?:\/\//i.test(trimmedInsta)) {
      Alert.alert('Invalid URL', 'Instagram / video link must start with http:// or https://');
      return;
    }
    if (refImages.length === 0 && !trimmedInsta && !quoteNotes.trim()) {
      Alert.alert('Add Details', 'Upload a reference photo, Instagram reel link, or instructions.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await mobileApiFetch<QuoteItem>('/storefront/custom-quotes', {
        method: 'POST',
        body: JSON.stringify({
          recipientType: recipient,
          contactPhone: cleanPhone,
          deliveryAddress: quoteAddress.trim(),
          referenceImageUrls: refImages,
          ...(trimmedInsta ? { instagramUrl: trimmedInsta } : {}),
          customerNotes: quoteNotes.trim() || undefined,
        }),
      });
      if (!res.success) {
        Alert.alert('Error', formatApiError(res.error, 'Could not submit quote request.'));
        return;
      }
      setRefImages([]);
      setInstagramUrl('');
      setQuoteNotes('');
      await loadProductsAndQuotes();
      Alert.alert('Quote Submitted', 'Our team will review your photo/link and send an estimate.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmApprovedQuote(quote: QuoteItem, paymentMode: 'ONLINE' | 'COD') {
    if (!user) {
      navigation.navigate('Auth', undefined);
      return;
    }
    const cleanPhone = (quote.contactPhone ?? quotePhone ?? user.phone ?? '')
      .replace(/\D/g, '')
      .slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      Alert.alert('Invalid Phone', 'Enter a valid 10-digit WhatsApp mobile number above first.');
      return;
    }
    const line1 = (quote.deliveryAddress ?? quoteAddress ?? 'Nanded, Maharashtra').trim();
    if (line1.length < 3) {
      Alert.alert('Address Required', 'Enter your delivery address above first.');
      return;
    }

    setConfirmingId(quote.id);
    try {
      const res = await mobileApiFetch<{ id: string; orderNumber: string }>(
        `/storefront/custom-quotes/${quote.id}/confirm-order`,
        {
          method: 'POST',
          body: JSON.stringify({
            paymentMode,
            shippingAddress: {
              label: 'Custom Quote Delivery',
              recipientName: user.fullName,
              phone: cleanPhone,
              line1,
              city: 'Nanded',
              state: 'Maharashtra',
              stateCode: '27',
              pincode: '431601',
              isDefault: false,
            },
          }),
        },
      );
      if (!res.success || !res.data) {
        Alert.alert('Confirmation Failed', formatApiError(res.error, 'Could not place order.'));
        return;
      }

      const { id: orderId, orderNumber } = res.data;
      if (paymentMode === 'ONLINE') {
        const payRes = await mobileApiFetch<{ upiUri?: string }>('/payments/initiate', {
          method: 'POST',
          body: JSON.stringify({ orderId, gateway: 'UPI_DIRECT' }),
        });
        if (payRes.success && payRes.data?.upiUri) {
          void Linking.openURL(payRes.data.upiUri).catch(() => undefined);
        }
      }

      await loadProductsAndQuotes();
      Alert.alert('Order Confirmed!', `Custom hamper order ${orderNumber} placed.`, [
        {
          text: 'Track Order →',
          onPress: () => navigation.navigate('TrackOrder', { orderNumber }),
        },
      ]);
    } finally {
      setConfirmingId(null);
    }
  }

  function handleBookPartySetup() {
    const chosen = stocked.filter((p) => p.variants[0] && selectedIds.includes(p.variants[0].id));
    if (venue.trim().length < 3 || chosen.length === 0) {
      Alert.alert('Incomplete Details', 'Enter venue address and select at least one decor item.');
      return;
    }
    chosen.forEach((p, idx) => {
      const v = p.variants[0];
      if (!v) return;
      addItem({
        variantId: v.id,
        productName: p.name,
        variantName: v.variantName,
        sku: v.sku,
        unitPrice: Number(v.discountPrice ?? v.sellingPrice),
        quantity: 1,
        giftWrapRequired: false,
        giftMessage:
          idx === 0
            ? `[3–4 Hr Party Setup · ${setupTier}] Venue: ${venue} | Event Time: ${eventTime}`
            : undefined,
        imageUrl: resolveMediaUrl(p.images?.[0]?.url) ?? undefined,
      });
    });
    navigation.navigate('CartTab');
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Custom Hampers &amp; Party Setup</Text>
        <View style={styles.modeTabs}>
          {([
            ['hamper', 'Combine'],
            ['quote', 'Photo Quote'],
            ['party', 'Party Setup'],
          ] as const).map(([key, label]) => (
            <TouchableOpacity
              key={key}
              onPress={() => setMode(key)}
              style={[styles.modeBtn, mode === key && styles.modeBtnActive]}
            >
              <Text style={[styles.modeText, mode === key && styles.modeTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {mode === 'hamper' || mode === 'party' ? (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {mode === 'hamper'
                  ? '1. Pick Products to Combine in Your Hamper'
                  : '1. Pick Party & Balloon Items for 3–4 Hr Setup'}
              </Text>
              {stocked.length === 0 ? (
                <Text style={styles.subText}>
                  No stocked products loaded yet. Check server connection or pull to refresh on Home.
                </Text>
              ) : (
                stocked.map((p) => {
                  const v = p.variants[0];
                  if (!v) return null;
                  const selected = selectedIds.includes(v.id);
                  return (
                    <TouchableOpacity
                      key={p.id}
                      onPress={() => toggleSelect(v.id)}
                      style={[styles.pickRow, selected && styles.pickRowActive]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pickName}>{p.name}</Text>
                        <Text style={styles.pickMeta}>
                          {p.category?.name ?? 'Gift'} · ₹{v.discountPrice ?? v.sellingPrice}
                        </Text>
                      </View>
                      <Text style={styles.pickCheck}>{selected ? '✓ Selected' : '+ Add'}</Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>

            <View style={styles.card}>
              {mode === 'hamper' ? (
                <>
                  <Text style={styles.cardTitle}>2. Greeting Card &amp; Resin Pre-Booking</Text>
                  <TextInput
                    placeholder="Surprise For (e.g. Wife, Boyfriend, Best Friend)"
                    value={recipient}
                    onChangeText={setRecipient}
                    style={styles.input}
                  />
                  <TextInput
                    placeholder="Personalised card message..."
                    value={cardMessage}
                    onChangeText={setCardMessage}
                    multiline
                    style={[styles.input, { minHeight: 68 }]}
                  />
                  <View style={styles.switchRow}>
                    <Text style={styles.switchText}>Include 1-Day Resin / Handmade Pre-Book</Text>
                    <Switch value={includeResin} onValueChange={setIncludeResin} />
                  </View>
                  <TouchableOpacity onPress={handleAddHamperToCart} style={styles.primaryBtn}>
                    <Text style={styles.primaryBtnText}>
                      Add Combined Hamper to Cart ({selectedIds.length}) →
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.cardTitle}>2. Event Venue &amp; Arrival Timing</Text>
                  <TextInput
                    placeholder="Event Venue / Area in Nanded"
                    value={venue}
                    onChangeText={setVenue}
                    style={styles.input}
                  />
                  <TextInput
                    placeholder="Event Start Time (e.g. 6:00 PM)"
                    value={eventTime}
                    onChangeText={setEventTime}
                    style={styles.input}
                  />
                  <View style={styles.tierWrap}>
                    {SETUP_TIERS.map((tier) => (
                      <TouchableOpacity
                        key={tier.id}
                        onPress={() => setSetupTier(tier.id)}
                        style={[styles.tierBtn, setupTier === tier.id && styles.tierBtnActive]}
                      >
                        <Text
                          style={[
                            styles.tierText,
                            setupTier === tier.id && styles.tierTextActive,
                          ]}
                        >
                          {tier.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity onPress={handleBookPartySetup} style={styles.primaryBtn}>
                    <Text style={styles.primaryBtnText}>Continue to Cart &amp; Schedule →</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Upload Inspiration Photo or Instagram Reel</Text>
            <Text style={styles.subText}>
              Send reference photos or a video link — our designer calls/WhatsApps an estimate and
              unlocks payment.
            </Text>
            <TouchableOpacity
              onPress={() => void handlePickQuoteImage()}
              disabled={submitting}
              style={styles.uploadBtn}
            >
              <Text style={styles.uploadBtnText}>
                {submitting ? 'Uploading...' : `+ Pick Reference Photo (${refImages.length}/5)`}
              </Text>
            </TouchableOpacity>
            {refImages.length > 0 ? (
              <ScrollView horizontal style={{ marginVertical: 8 }}>
                {refImages.map((u) => (
                  <TouchableOpacity
                    key={u}
                    onPress={() => setRefImages((prev) => prev.filter((item) => item !== u))}
                    style={{ marginRight: 8, alignItems: 'center' }}
                  >
                    <Image
                      source={{ uri: resolveMediaUrl(u) ?? u }}
                      style={{ width: 68, height: 68, borderRadius: 8 }}
                    />
                    <Text style={{ fontSize: 10, color: COLORS.rose700, marginTop: 2 }}>
                      Remove
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}
            <TextInput
              placeholder="Instagram Reel / Video Reference URL (Optional)"
              value={instagramUrl}
              onChangeText={setInstagramUrl}
              autoCapitalize="none"
              style={styles.input}
            />
            <TextInput
              placeholder="10-digit WhatsApp Mobile Number *"
              value={quotePhone}
              onChangeText={setQuotePhone}
              keyboardType="phone-pad"
              maxLength={10}
              style={styles.input}
            />
            <TextInput
              placeholder="Delivery Area / Address *"
              value={quoteAddress}
              onChangeText={setQuoteAddress}
              style={styles.input}
            />
            <TextInput
              placeholder="Colours, names to print, budget..."
              value={quoteNotes}
              onChangeText={setQuoteNotes}
              multiline
              style={[styles.input, { minHeight: 68 }]}
            />
            <TouchableOpacity
              onPress={() => void handleSubmitQuote()}
              disabled={submitting}
              style={[styles.primaryBtn, submitting && { opacity: 0.65 }]}
            >
              <Text style={styles.primaryBtnText}>
                {submitting ? 'Submitting...' : 'Request Price Estimate →'}
              </Text>
            </TouchableOpacity>

            {myQuotes.length > 0 ? (
              <View style={{ marginTop: 18 }}>
                <Text style={styles.cardTitle}>My Quote Requests ({myQuotes.length})</Text>
                {myQuotes.map((q) => (
                  <View key={q.id} style={styles.quoteRow}>
                    <Text style={styles.pickName}>
                      {q.quoteNumber} · {q.status.replace(/_/g, ' ')}
                    </Text>
                    <Text style={styles.pickMeta}>
                      {q.approvedAmount
                        ? `Approved Estimate: ₹${q.approvedAmount}`
                        : 'Awaiting admin estimate'}
                    </Text>
                    {q.adminEstimateNote ? (
                      <Text style={styles.pickMeta}>Note: {q.adminEstimateNote}</Text>
                    ) : null}
                    {q.status === 'QUOTED_APPROVED' && q.approvedAmount ? (
                      <View style={styles.quoteActions}>
                        <TouchableOpacity
                          onPress={() => void handleConfirmApprovedQuote(q, 'ONLINE')}
                          disabled={confirmingId === q.id}
                          style={styles.quotePayBtn}
                        >
                          <Text style={styles.quotePayText}>
                            {confirmingId === q.id ? 'Placing...' : 'Pay Online'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleConfirmApprovedQuote(q, 'COD')}
                          disabled={confirmingId === q.id}
                          style={styles.quoteCodBtn}
                        >
                          <Text style={styles.quoteCodText}>Confirm COD</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  header: { backgroundColor: COLORS.navy900, padding: 16 },
  headerTitle: { color: COLORS.white, fontSize: 17, fontWeight: '800', marginBottom: 10 },
  modeTabs: { flexDirection: 'row', gap: 8 },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.navy800,
    alignItems: 'center',
  },
  modeBtnActive: { backgroundColor: COLORS.gold500 },
  modeText: { color: COLORS.navy100, fontSize: 12, fontWeight: '700' },
  modeTextActive: { color: COLORS.navy950 },
  scroll: { padding: 14, paddingBottom: 32, gap: 14 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  subText: { fontSize: 12, color: COLORS.slate500 },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  pickRowActive: { backgroundColor: COLORS.gold50, borderColor: COLORS.gold500 },
  pickName: { fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  pickMeta: { fontSize: 11, color: COLORS.slate500, marginTop: 2 },
  pickCheck: { fontSize: 12, fontWeight: '800', color: COLORS.gold600 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: COLORS.cream,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchText: { fontSize: 12, fontWeight: '600', color: COLORS.navy900 },
  tierWrap: { gap: 8 },
  tierBtn: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    padding: 10,
  },
  tierBtnActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  tierText: { fontSize: 12, fontWeight: '600', color: COLORS.navy900 },
  tierTextActive: { color: COLORS.gold400 },
  uploadBtn: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.gold50,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  uploadBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  primaryBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: COLORS.gold400, fontSize: 13, fontWeight: '800' },
  quoteRow: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: COLORS.slate100,
    marginTop: 8,
    gap: 4,
  },
  quoteActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  quotePayBtn: {
    flex: 1,
    backgroundColor: COLORS.gold500,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  quotePayText: { fontSize: 12, fontWeight: '900', color: COLORS.navy950 },
  quoteCodBtn: {
    flex: 1,
    backgroundColor: COLORS.navy900,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  quoteCodText: { fontSize: 12, fontWeight: '800', color: COLORS.gold400 },
});
