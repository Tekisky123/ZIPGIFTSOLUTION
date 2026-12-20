import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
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
import { Ionicons } from '@expo/vector-icons';
import { CategoryFilterBar } from '../components/CategoryFilterBar';
import {
  DeliveredSampleShowcase,
  type DeliveredSampleItem,
} from '../components/DeliveredSampleShowcase';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import type { CustomerTabParamList, RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';
import {
  getProductAvailableQty,
  type MobileCategory,
  type MobileProduct,
  type MobileProductVariant,
} from '../types/catalog';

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

const BUDGET_FILTERS = [
  { id: 'all', label: 'Any Price', min: undefined, max: undefined },
  { id: 'under500', label: 'Under ₹500', min: undefined, max: 500 },
  { id: '500to1000', label: '₹500–₹1,000', min: 500, max: 1000 },
  { id: 'above1000', label: '₹1,000+', min: 1000, max: undefined },
] as const;

const PICKER_PAGE_SIZE = 6;

interface SelectedHamperEntry {
  product: MobileProduct;
  variant: MobileProductVariant;
}

export function CustomScreen({ navigation, route }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const addItem = useMobileCartStore((s) => s.addItem);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [mode, setMode] = useState<'hamper' | 'quote' | 'party' | 'samples'>(
    route.params?.initialMode ?? 'hamper',
  );
  const [sampleCategory, setSampleCategory] = useState<string>('All');
  const [categories, setCategories] = useState<MobileCategory[]>([]);
  const [products, setProducts] = useState<MobileProduct[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [budgetFilter, setBudgetFilter] = useState<(typeof BUDGET_FILTERS)[number]['id']>('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedHamperEntry>>({});
  const [recipient, setRecipient] = useState('Wife / Anniversary Surprise');
  const [cardMessage, setCardMessage] = useState('');
  const [includeResin, setIncludeResin] = useState(true);

  // Bespoke quote state
  const [refImages, setRefImages] = useState<string[]>([]);
  const [instagramUrl, setInstagramUrl] = useState('');
  const [quotePhone, setQuotePhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [quoteAddress, setQuoteAddress] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [myQuotes, setMyQuotes] = useState<QuoteItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmedOrderNumber, setConfirmedOrderNumber] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [bagFeedback, setBagFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Party setup state
  const [eventTime, setEventTime] = useState('6:00 PM');
  const [setupTier, setSetupTier] = useState<'SIMPLE' | 'THEME' | 'GRAND'>('THEME');
  const [venue, setVenue] = useState('');

  useEffect(() => {
    if (route.params?.initialMode) {
      setMode(route.params.initialMode);
    }
  }, [route.params]);

  useEffect(() => {
    if (!user) {
      setQuotePhone('');
      setQuoteAddress('');
      setQuoteNotes('');
      setRefImages([]);
      setInstagramUrl('');
      setMyQuotes([]);
      setConfirmedOrderNumber(null);
      setQuoteError(null);
      setVenue('');
      setCardMessage('');
      setRecipient('Wife / Anniversary Surprise');
      setSelectedMap({});
      setBagFeedback(null);
      return;
    }

    if (user.phone) {
      setQuotePhone((prev) => prev || user.phone!.replace(/^\+91/, ''));
    }

    let active = true;
    mobileApiFetch<
      Array<{ line1: string; city: string; state: string; pincode: string; isDefault: boolean }>
    >('/storefront/addresses')
      .then((res) => {
        if (!active || !res.success || !Array.isArray(res.data) || res.data.length === 0) return;
        const preferred = res.data.find((a) => a.isDefault) ?? res.data[0]!;
        const formatted = `${preferred.line1}, ${preferred.city}, ${preferred.state} - ${preferred.pincode}`;
        setQuoteAddress((prev) => prev || formatted);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    mobileApiFetch<MobileCategory[]>('/catalog/categories')
      .then((res) => {
        if (res.success && Array.isArray(res.data)) {
          setCategories(res.data.filter((c) => c.slug !== 'test'));
        }
      })
      .catch(() => undefined);
  }, []);

  const loadProductsPage = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoadingProducts(true);

      try {
        const budget =
          BUDGET_FILTERS.find((b) => b.id === budgetFilter) ?? BUDGET_FILTERS[0];
        const qs = new URLSearchParams({
          status: 'ACTIVE',
          inStockOnly: 'true',
          page: String(targetPage),
          limit: String(PICKER_PAGE_SIZE),
        });
        if (debouncedSearch) qs.set('search', debouncedSearch);
        if (selectedCategoryId) qs.set('categoryId', selectedCategoryId);
        if (budget.min !== undefined) qs.set('minPrice', String(budget.min));
        if (budget.max !== undefined) qs.set('maxPrice', String(budget.max));

        const prodRes = await mobileApiFetch<MobileProduct[]>(
          `/catalog/products?${qs.toString()}`,
        );
        if (prodRes.success && Array.isArray(prodRes.data)) {
          setProducts((prev) => (append ? [...prev, ...prodRes.data!] : prodRes.data!));
          setPage(prodRes.meta?.page ?? targetPage);
          setTotalPages(prodRes.meta?.totalPages ?? 1);
          setTotalProducts(prodRes.meta?.total ?? prodRes.data.length);
        }
      } finally {
        setLoadingProducts(false);
        setLoadingMore(false);
      }
    },
    [debouncedSearch, selectedCategoryId, budgetFilter],
  );

  const loadProductsAndQuotes = useCallback(async () => {
    await loadProductsPage(1, false);
    if (useMobileAuthStore.getState().accessToken) {
      const qRes = await mobileApiFetch<QuoteItem[]>('/storefront/custom-quotes');
      if (qRes.success && qRes.data) {
        setMyQuotes(qRes.data.filter((q) => q.status !== 'CONVERTED_TO_ORDER'));
      }
    } else {
      setMyQuotes([]);
    }
  }, [loadProductsPage]);

  useEffect(() => {
    void loadProductsPage(1, false);
  }, [loadProductsPage]);

  useEffect(() => {
    if (useMobileAuthStore.getState().accessToken) {
      mobileApiFetch<QuoteItem[]>('/storefront/custom-quotes')
        .then((qRes) => {
          if (qRes.success && qRes.data) {
            setMyQuotes(qRes.data.filter((q) => q.status !== 'CONVERTED_TO_ORDER'));
          }
        })
        .catch(() => undefined);
    } else {
      setMyQuotes([]);
    }
  }, [user]);

  const stocked = products.filter((p) => p.variants?.length > 0 && getProductAvailableQty(p) > 0);
  const selectedEntries = Object.values(selectedMap);
  const selectedTotal = selectedEntries.reduce(
    (sum, entry) => sum + Number(entry.variant.discountPrice ?? entry.variant.sellingPrice),
    0,
  );

  function toggleSelect(product: MobileProduct, variant: MobileProductVariant) {
    setSelectedMap((prev) => {
      if (prev[variant.id]) {
        const next = { ...prev };
        delete next[variant.id];
        return next;
      }
      return { ...prev, [variant.id]: { product, variant } };
    });
  }

  function handleAddHamperToCart() {
    setBagFeedback(null);
    if (selectedEntries.length === 0) {
      const msg = 'Choose at least one stocked gift to combine into your hamper.';
      setBagFeedback({ type: 'error', text: msg });
      if (Platform.OS !== 'web') Alert.alert('Select Items', msg);
      return;
    }
    selectedEntries.forEach(({ product: p, variant: v }, idx) => {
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
    const addedCount = selectedEntries.length;
    setSelectedMap({});
    setBagFeedback({
      type: 'success',
      text: `${addedCount} combined item(s) added to your bag.`,
    });
    if (Platform.OS !== 'web') {
      Alert.alert('Added Custom Hamper', `${addedCount} combined items added to bag!`, [
        { text: 'OK' },
        { text: 'View Cart', onPress: () => navigation.navigate('CartTab') },
      ]);
    }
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
    setQuoteError(null);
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
        const msg = formatApiError(res.error, 'Could not place order.');
        setQuoteError(msg);
        if (Platform.OS !== 'web') Alert.alert('Confirmation Failed', msg);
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
      setConfirmedOrderNumber(orderNumber);
      if (Platform.OS !== 'web') {
        Alert.alert('Order Confirmed!', `Custom hamper order ${orderNumber} placed.`, [
          {
            text: 'Track Order →',
            onPress: () => navigation.navigate('TrackOrder', { orderNumber }),
          },
        ]);
      }
    } finally {
      setConfirmingId(null);
    }
  }

  function handleBookPartySetup() {
    setBagFeedback(null);
    if (venue.trim().length < 3 || selectedEntries.length === 0) {
      const msg = 'Enter venue address and select at least one decor item.';
      setBagFeedback({ type: 'error', text: msg });
      if (Platform.OS !== 'web') Alert.alert('Incomplete Details', msg);
      return;
    }
    selectedEntries.forEach(({ product: p, variant: v }, idx) => {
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
            ? `[3–4 Hr Event Setup · ${setupTier}] Venue: ${venue} | Event Time: ${eventTime}`
            : undefined,
        imageUrl: resolveMediaUrl(p.images?.[0]?.url) ?? undefined,
      });
    });
    setSelectedMap({});
    navigation.navigate('CartTab');
  }

  function handleUseSampleForQuote(sample: DeliveredSampleItem) {
    setMode('quote');
    setQuoteNotes(sample.suggestedNote);
    if (sample.mediaType === 'IMAGE' && sample.mediaUrl) {
      setRefImages((prev) =>
        prev.includes(sample.mediaUrl!) ? prev : [...prev.slice(0, 4), sample.mediaUrl!],
      );
    }
    if (sample.instagramUrl) {
      setInstagramUrl(sample.instagramUrl);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Custom Hampers &amp; Event Setup</Text>
        <View style={styles.modeTabs}>
          {([
            ['hamper', 'Combine'],
            ['samples', 'Samples'],
            ['quote', 'Photo Quote'],
            ['party', 'Event Setup'],
          ] as const).map(([key, label]) => (
            <TouchableOpacity
              key={key}
              onPress={() => {
                if (key === 'samples') setSampleCategory('All');
                setMode(key);
              }}
              style={[styles.modeBtn, mode === key && styles.modeBtnActive]}
            >
              <Text style={[styles.modeText, mode === key && styles.modeTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scroll,
          (mode === 'hamper' || mode === 'party') &&
            selectedEntries.length > 0 && { paddingBottom: 88 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {mode === 'samples' ? (
          <DeliveredSampleShowcase
            initialCategory={sampleCategory}
            onUseSampleForQuote={handleUseSampleForQuote}
            onBuildComboFromSample={() => setMode('hamper')}
          />
        ) : mode === 'hamper' || mode === 'party' ? (
          <>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => {
                setSampleCategory(mode === 'party' ? 'Party Decoration' : 'All');
                setMode('samples');
              }}
              style={styles.samplesTeaserBanner}
            >
              <View style={styles.samplesTeaserIcon}>
                <Ionicons
                  name={mode === 'party' ? 'sparkles-outline' : 'images-outline'}
                  size={18}
                  color={COLORS.navy950}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.samplesTeaserTitle}>
                  {mode === 'party'
                    ? 'Event Setup Photos & Videos'
                    : 'Delivered Hamper Photos & Videos'}
                </Text>
                <Text style={styles.samplesTeaserSub}>
                  {mode === 'party'
                    ? 'See real 3–4 hr balloon & venue setups delivered by our team'
                    : 'See real hampers crafted & delivered by our team for inspiration'}
                </Text>
              </View>
              <Text style={styles.samplesTeaserCta}>View →</Text>
            </TouchableOpacity>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {mode === 'hamper'
                  ? '1. Pick Products to Combine in Your Hamper'
                  : '1. Pick Party & Balloon Items for 3–4 Hr Setup'}
              </Text>

              {selectedEntries.length > 0 ? (
                <View style={styles.selectedTray}>
                  <View style={styles.trayHeader}>
                    <Text style={styles.trayTitle}>
                      Selected ({selectedEntries.length}) · ₹{selectedTotal}
                    </Text>
                    <TouchableOpacity onPress={() => setSelectedMap({})}>
                      <Text style={styles.trayClear}>Clear All</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {selectedEntries.map(({ product: sp, variant: sv }) => (
                      <TouchableOpacity
                        key={sv.id}
                        onPress={() => toggleSelect(sp, sv)}
                        style={styles.selectedChip}
                      >
                        <Text style={styles.selectedChipText} numberOfLines={1}>
                          {sp.name} · ₹{sv.discountPrice ?? sv.sellingPrice} ✕
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              ) : null}

              <View style={[styles.searchBox, searchFocused && styles.searchBoxFocused]}>
                <Ionicons name="search" size={16} color={searchFocused ? COLORS.navy900 : COLORS.slate400} />
                <TextInput
                  placeholder="Search 1,000+ gifts by name, SKU or tag..."
                  placeholderTextColor={COLORS.slate400}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  style={[
                    styles.searchInput,
                    Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
                  ]}
                />
                {searchQuery.length > 0 ? (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={16} color={COLORS.slate400} />
                  </TouchableOpacity>
                ) : null}
              </View>

              <CategoryFilterBar
                categories={categories}
                selectedCategoryId={selectedCategoryId}
                onSelectCategory={setSelectedCategoryId}
                compactLimit={4}
              />

              <View style={styles.budgetWrap}>
                {BUDGET_FILTERS.map((b) => {
                  const active = budgetFilter === b.id;
                  return (
                    <TouchableOpacity
                      key={b.id}
                      onPress={() => setBudgetFilter(b.id)}
                      style={[styles.budgetChip, active && styles.budgetChipActive]}
                    >
                      <Text style={[styles.budgetChipText, active && styles.budgetChipTextActive]}>
                        {b.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.countMeta}>
                {totalProducts > 0
                  ? `Showing ${(page - 1) * PICKER_PAGE_SIZE + 1}–${Math.min(
                      (page - 1) * PICKER_PAGE_SIZE + stocked.length,
                      totalProducts,
                    )} of ${totalProducts} in-stock gifts`
                  : '0 in-stock gifts'}
              </Text>

              {loadingProducts ? (
                <ActivityIndicator color={COLORS.navy900} style={{ marginVertical: 18 }} />
              ) : stocked.length === 0 ? (
                <Text style={styles.subText}>
                  No stocked products matched your search/filter. Try clearing filters.
                </Text>
              ) : (
                stocked.map((p) => {
                  const v = p.variants[0];
                  if (!v) return null;
                  const selected = Boolean(selectedMap[v.id]);
                  const thumb = resolveMediaUrl(p.images?.[0]?.url);
                  return (
                    <TouchableOpacity
                      key={p.id}
                      onPress={() => toggleSelect(p, v)}
                      style={[styles.pickRow, selected && styles.pickRowActive]}
                    >
                      <View style={styles.pickThumbWrap}>
                        {thumb ? (
                          <Image source={{ uri: thumb }} style={styles.pickThumb} resizeMode="cover" />
                        ) : (
                          <Ionicons name="gift-outline" size={18} color={COLORS.navy700} />
                        )}
                      </View>
                      <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                        <Text style={styles.pickName} numberOfLines={2}>
                          {p.name}
                        </Text>
                        <Text style={styles.pickMeta} numberOfLines={1}>
                          {p.category?.name ?? 'Gift'} · ₹{v.discountPrice ?? v.sellingPrice}
                        </Text>
                      </View>
                      <Text style={styles.pickCheck}>{selected ? '✓ Added' : '+ Add'}</Text>
                    </TouchableOpacity>
                  );
                })
              )}

              {totalPages > 1 ? (
                <View style={styles.pagerBar}>
                  <TouchableOpacity
                    disabled={page <= 1 || loadingProducts}
                    onPress={() => void loadProductsPage(page - 1, false)}
                    style={[styles.pagerBtn, (page <= 1 || loadingProducts) && styles.pagerBtnDisabled]}
                  >
                    <Text style={styles.pagerBtnText}>‹ Prev</Text>
                  </TouchableOpacity>
                  <Text style={styles.pagerInfo}>
                    Page {page} of {totalPages}
                  </Text>
                  <TouchableOpacity
                    disabled={page >= totalPages || loadingProducts}
                    onPress={() => void loadProductsPage(page + 1, false)}
                    style={[
                      styles.pagerBtn,
                      (page >= totalPages || loadingProducts) && styles.pagerBtnDisabled,
                    ]}
                  >
                    <Text style={styles.pagerBtnText}>Next ›</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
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
                      Add Combined Hamper to Cart ({selectedEntries.length} · ₹{selectedTotal}) →
                    </Text>
                  </TouchableOpacity>
                  {bagFeedback ? (
                    <View
                      style={[
                        styles.bagBanner,
                        bagFeedback.type === 'success' ? styles.bagBannerOk : styles.errorBanner,
                      ]}
                    >
                      <Text
                        style={[
                          styles.bagBannerText,
                          bagFeedback.type === 'success'
                            ? styles.confirmedTitle
                            : styles.errorText,
                        ]}
                      >
                        {bagFeedback.text}
                      </Text>
                      {bagFeedback.type === 'success' ? (
                        <TouchableOpacity
                          onPress={() => navigation.navigate('CartTab')}
                          style={styles.confirmedTrackBtn}
                        >
                          <Text style={styles.confirmedTrackText}>View Cart / Bag →</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}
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
                  {bagFeedback?.type === 'error' ? (
                    <View style={styles.errorBanner}>
                      <Text style={styles.errorText}>{bagFeedback.text}</Text>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          </>
        ) : !user ? (
          <View style={styles.authGateCard}>
            <Ionicons name="lock-closed-outline" size={26} color={COLORS.navy900} />
            <Text style={styles.cardTitle}>Sign In Required for Photo Quote</Text>
            <Text style={styles.subText}>
              Sign in or create an account to upload hamper reference photos, view your saved
              quotes, and receive price estimates securely.
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Auth', undefined)}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Sign In / Register →</Text>
            </TouchableOpacity>
          </View>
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

            {confirmedOrderNumber ? (
              <View style={styles.confirmedBanner}>
                <Text style={styles.confirmedTitle}>Custom Order Placed Successfully!</Text>
                <Text selectable style={styles.confirmedId}>
                  Order / Tracking ID: {confirmedOrderNumber}
                </Text>
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('TrackOrder', { orderNumber: confirmedOrderNumber })
                  }
                  style={styles.confirmedTrackBtn}
                >
                  <Text style={styles.confirmedTrackText}>Track Order Live →</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {quoteError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{quoteError}</Text>
              </View>
            ) : null}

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
      {(mode === 'hamper' || mode === 'party') && selectedEntries.length > 0 ? (
        <View style={styles.stickyFooter}>
          <View style={{ flex: 1 }}>
            <Text style={styles.stickyCount}>
              {selectedEntries.length} item{selectedEntries.length > 1 ? 's' : ''} selected
            </Text>
            <Text style={styles.stickyTotal}>₹{selectedTotal}</Text>
          </View>
          <TouchableOpacity
            onPress={() => scrollRef.current?.scrollToEnd({ animated: true })}
            style={styles.stickyBtn}
          >
            <Text style={styles.stickyBtnText}>Continue to Step 2 ↓</Text>
          </TouchableOpacity>
        </View>
      ) : null}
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
  scroll: {
    padding: 14,
    paddingBottom: 32,
    gap: 14,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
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
  confirmedBanner: {
    marginTop: 14,
    backgroundColor: COLORS.emerald50,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.emerald700,
    gap: 8,
  },
  confirmedTitle: { fontSize: 14, fontWeight: '800', color: COLORS.emerald700 },
  confirmedId: { fontSize: 13, fontWeight: '900', color: COLORS.navy900 },
  confirmedTrackBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  confirmedTrackText: { fontSize: 12, fontWeight: '800', color: COLORS.gold400 },
  errorBanner: {
    marginTop: 12,
    backgroundColor: COLORS.rose50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.rose700,
  },
  errorText: { fontSize: 12, fontWeight: '700', color: COLORS.rose700 },
  bagBanner: {
    marginTop: 8,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    gap: 8,
  },
  bagBannerOk: {
    backgroundColor: COLORS.emerald50,
    borderColor: COLORS.emerald700,
  },
  bagBannerText: { fontSize: 12, fontWeight: '700' },
  selectedTray: {
    backgroundColor: COLORS.gold50,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    gap: 6,
  },
  trayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trayTitle: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  trayClear: { fontSize: 11, fontWeight: '700', color: COLORS.rose700 },
  selectedChip: {
    backgroundColor: COLORS.navy900,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 6,
    maxWidth: 220,
  },
  selectedChipText: { color: COLORS.gold400, fontSize: 11, fontWeight: '700' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: COLORS.cream,
  },
  searchBoxFocused: {
    borderColor: COLORS.navy900,
    backgroundColor: COLORS.white,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
    fontSize: 13,
    color: COLORS.navy900,
  },
  budgetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  budgetChip: {
    borderWidth: 1,
    borderColor: COLORS.gold500,
    borderRadius: 8,
    backgroundColor: COLORS.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  budgetChipActive: { backgroundColor: COLORS.gold500 },
  budgetChipText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  budgetChipTextActive: { color: COLORS.navy950, fontWeight: '900' },
  countMeta: { fontSize: 11, color: COLORS.slate500, fontWeight: '600' },
  pickThumbWrap: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: COLORS.navy50,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  pickThumb: { width: '100%', height: '100%' },
  pagerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate100,
  },
  pagerBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  pagerBtnDisabled: {
    opacity: 0.38,
  },
  pagerBtnText: {
    color: COLORS.gold400,
    fontSize: 12,
    fontWeight: '800',
  },
  pagerInfo: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.navy900,
  },
  stickyFooter: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 10,
    maxWidth: 696,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.navy900,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  stickyCount: { color: COLORS.navy100, fontSize: 11, fontWeight: '600' },
  stickyTotal: { color: COLORS.gold400, fontSize: 15, fontWeight: '900' },
  stickyBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  stickyBtnText: { color: COLORS.navy950, fontSize: 12, fontWeight: '900' },
  samplesTeaserBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.navy900,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  samplesTeaserIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  samplesTeaserTitle: { color: COLORS.white, fontSize: 13, fontWeight: '800' },
  samplesTeaserSub: { color: COLORS.navy100, fontSize: 11, marginTop: 1 },
  samplesTeaserCta: { color: COLORS.gold400, fontSize: 12, fontWeight: '900' },
  authGateCard: {
    backgroundColor: COLORS.gold50,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    gap: 10,
  },
});
