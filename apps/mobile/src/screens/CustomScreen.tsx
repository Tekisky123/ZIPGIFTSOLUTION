import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { CategoryFilterBar } from '../components/CategoryFilterBar';
import {
  CombineHeroCard,
  CombineProductRow,
  CombineStepBar,
  CombineStepTwoPanel,
  getHamperWrapEntry,
  getHamperWrapFee,
  type SelectedHamperEntry,
} from '../components/CombineHamperSection';
import {
  DeliveredSampleShowcase,
  type DeliveredSampleItem,
} from '../components/DeliveredSampleShowcase';
import {
  DECOR_SETUP_TIERS,
  type DecorSetupTierId,
  EventSetupFooterActions,
  EventSetupHeroCard,
  EventSetupStepBar,
  EventSetupStepOneCard,
  formatArrivalWindow,
  getLocalIsoDate,
} from '../components/EventSetupSection';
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

const BUDGET_FILTERS = [
  { id: 'all', label: 'Any Price', min: undefined, max: undefined },
  { id: 'under500', label: 'Under ₹500', min: undefined, max: 500 },
  { id: '500to1000', label: '₹500–₹1,000', min: 500, max: 1000 },
  { id: 'above1000', label: '₹1,000+', min: 1000, max: undefined },
] as const;

const PICKER_PAGE_SIZE = 6;

export function CustomScreen({ navigation, route }: Props) {
  const { width } = useWindowDimensions();
  const user = useMobileAuthStore((s) => s.user);
  const addItem = useMobileCartStore((s) => s.addItem);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [mode, setMode] = useState<'hamper' | 'quote' | 'party' | 'samples'>(
    route.params?.initialMode ?? 'hamper',
  );
  const [combineGridY, setCombineGridY] = useState(0);
  const [stepTwoY, setStepTwoY] = useState(0);
  const [partyGridY, setPartyGridY] = useState(0);
  const [partyStepOneY, setPartyStepOneY] = useState(0);
  const [partyStepTwoY, setPartyStepTwoY] = useState(0);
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
  const [partySelectedMap, setPartySelectedMap] = useState<Record<string, SelectedHamperEntry>>({});
  const [recipient, setRecipient] = useState('Wife / Anniversary Surprise');
  const [customRecipient, setCustomRecipient] = useState('');
  const [targetDateLabel, setTargetDateLabel] = useState('Tomorrow (Fastest Express)');
  const [cardMessage, setCardMessage] = useState('');
  const [includeHamperWrap, setIncludeHamperWrap] = useState(true);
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

  // Event setup state
  const [eventType, setEventType] = useState('Birthday Party');
  const [customEventType, setCustomEventType] = useState('');
  const [eventDate, setEventDate] = useState(() => getLocalIsoDate(1));
  const [eventTime, setEventTime] = useState('5:00 PM');
  const [setupTier, setSetupTier] = useState<DecorSetupTierId>('basic');
  const [venue, setVenue] = useState('Nanded City');
  const [decorNotes, setDecorNotes] = useState('');
  const [partyError, setPartyError] = useState<string | null>(null);
  const [supportPhone, setSupportPhone] = useState<string | null>(null);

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
      setVenue('Nanded City');
      setCustomEventType('');
      setDecorNotes('');
      setPartyError(null);
      setCardMessage('');
      setRecipient('Wife / Anniversary Surprise');
      setSelectedMap({});
      setPartySelectedMap({});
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
    mobileApiFetch<{ supportPhone?: string }>('/legal/business-config')
      .then((res) => {
        if (res.success && res.data?.supportPhone) {
          setSupportPhone(res.data.supportPhone);
        }
      })
      .catch(() => undefined);
  }, []);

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

  const isTwoColumn = (mode === 'hamper' || mode === 'party') && width >= 880;
  const stocked = products.filter((p) => p.variants?.length > 0 && getProductAvailableQty(p) > 0);
  const selectedEntries = Object.values(selectedMap);
  const totalSelectedQty = selectedEntries.reduce((sum, entry) => sum + entry.quantity, 0);
  const selectedTotal = selectedEntries.reduce(
    (sum, entry) =>
      sum + Number(entry.variant.discountPrice ?? entry.variant.sellingPrice) * entry.quantity,
    0,
  );
  const partyEntries = Object.values(partySelectedMap);
  const partyTotalQty = partyEntries.reduce((sum, entry) => sum + entry.quantity, 0);
  const partySelectedTotal = partyEntries.reduce(
    (sum, entry) =>
      sum + Number(entry.variant.discountPrice ?? entry.variant.sellingPrice) * entry.quantity,
    0,
  );
  const wrapPricing = getHamperWrapFee(selectedEntries, includeHamperWrap);
  const hamperEstimatedTotal = selectedEntries.length > 0 ? selectedTotal + wrapPricing.totalFee : 0;
  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedCategoryId || budgetFilter !== 'all',
  );

  function addEntryTo(
    setter: typeof setSelectedMap,
    product: MobileProduct,
    variant: MobileProductVariant,
  ) {
    setPartyError(null);
    setBagFeedback(null);
    setter((prev) => {
      const existing = prev[variant.id];
      const maxAvail = Math.max(1, getProductAvailableQty(product));
      if (existing) {
        if (existing.quantity >= maxAvail) return prev;
        return {
          ...prev,
          [variant.id]: { ...existing, quantity: existing.quantity + 1 },
        };
      }
      return { ...prev, [variant.id]: { product, variant, quantity: 1 } };
    });
  }

  function incrementEntryIn(setter: typeof setSelectedMap, variantId: string) {
    setPartyError(null);
    setBagFeedback(null);
    setter((prev) => {
      const existing = prev[variantId];
      if (!existing) return prev;
      const maxAvail = Math.max(1, getProductAvailableQty(existing.product));
      if (existing.quantity >= maxAvail) return prev;
      return {
        ...prev,
        [variantId]: { ...existing, quantity: existing.quantity + 1 },
      };
    });
  }

  function decrementEntryIn(setter: typeof setSelectedMap, variantId: string) {
    setPartyError(null);
    setBagFeedback(null);
    setter((prev) => {
      const existing = prev[variantId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const next = { ...prev };
        delete next[variantId];
        return next;
      }
      return {
        ...prev,
        [variantId]: { ...existing, quantity: existing.quantity - 1 },
      };
    });
  }

  function removeEntryFrom(setter: typeof setSelectedMap, variantId: string) {
    setPartyError(null);
    setBagFeedback(null);
    setter((prev) => {
      if (!prev[variantId]) return prev;
      const next = { ...prev };
      delete next[variantId];
      return next;
    });
  }

  function handleQuickPickPartyItems() {
    setPartyError(null);
    if (stocked.length === 0) return;
    const label = eventType.toLowerCase();
    const matched = stocked.filter((p) => {
      const text = `${p.name} ${p.category?.name ?? ''}`.toLowerCase();
      if (label.includes('anniversary') || label.includes('couple')) {
        return /candle|light|balloon|frame|rose|flower|decor|hamper/.test(text);
      }
      return /balloon|decor|light|arch|party|birthday|cake|banner|candle|gift/.test(text);
    });
    const picks = (matched.length >= 2 ? matched : stocked).slice(0, 2);
    const nextMap: Record<string, SelectedHamperEntry> = {};
    for (const p of picks) {
      const v = p.variants[0];
      if (v) nextMap[v.id] = { product: p, variant: v, quantity: 1 };
    }
    setPartySelectedMap(nextMap);
    if (!isTwoColumn && partyStepTwoY > 0) {
      scrollRef.current?.scrollTo({
        y: Math.max(0, partyGridY + partyStepTwoY - 8),
        animated: true,
      });
    }
  }

  function handleResetPickerFilters() {
    setSearchQuery('');
    setDebouncedSearch('');
    setSelectedCategoryId('');
    setBudgetFilter('all');
    setPage(1);
  }

  function handleQuickPickCombo() {
    setBagFeedback(null);
    if (stocked.length === 0) return;
    const label = (
      recipient === 'Other' && customRecipient.trim() ? customRecipient : recipient
    ).toLowerCase();
    const matched = stocked.filter((p) => {
      const text = `${p.name} ${p.category?.name ?? ''}`.toLowerCase();
      if (label.includes('wife') || label.includes('girl')) {
        return /teddy|crystal|frame|perfume|hamper|watch/.test(text);
      }
      if (label.includes('husband') || label.includes('boy')) {
        return /watch|perfume|frame|hamper|mug/.test(text);
      }
      return /birthday|hamper|teddy|frame|gift|painting/.test(text);
    });
    const picks = (matched.length >= 2 ? matched : stocked).slice(0, 2);
    const nextMap: Record<string, SelectedHamperEntry> = {};
    for (const p of picks) {
      const v = p.variants[0];
      if (v) nextMap[v.id] = { product: p, variant: v, quantity: 1 };
    }
    setSelectedMap(nextMap);
    if (!isTwoColumn && stepTwoY > 0) {
      scrollRef.current?.scrollTo({ y: Math.max(0, combineGridY + stepTwoY - 8), animated: true });
    }
  }

  function handleAddHamperToCart() {
    setBagFeedback(null);
    if (selectedEntries.length === 0) {
      const msg = 'Pick at least one stocked gift in Step 1 (or tap Quick-Pick Starter Combo).';
      setBagFeedback({ type: 'error', text: msg });
      if (Platform.OS !== 'web') Alert.alert('Select Items', msg);
      return;
    }

    const effectiveRecipient =
      recipient === 'Other' && customRecipient.trim() ? customRecipient.trim() : recipient;
    const wrapTarget = getHamperWrapEntry(selectedEntries);
    const orderedEntries = wrapTarget
      ? [wrapTarget, ...selectedEntries.filter((e) => e.variant.id !== wrapTarget.variant.id)]
      : selectedEntries;

    orderedEntries.forEach(({ product: p, variant: v, quantity }, idx) => {
      const unitWrapFee = Number(p.customizationConfig?.giftWrapFee ?? 49);
      const isPrimaryBoxLine = idx === 0;
      addItem({
        variantId: v.id,
        productName: p.name,
        variantName: v.variantName,
        sku: v.sku,
        unitPrice: Number(v.discountPrice ?? v.sellingPrice),
        quantity,
        giftWrapRequired: isPrimaryBoxLine && includeHamperWrap,
        giftWrapFee: isPrimaryBoxLine && includeHamperWrap ? unitWrapFee : undefined,
        giftMessage: isPrimaryBoxLine
          ? `[Custom Hamper · ${effectiveRecipient} · ${targetDateLabel}${
              includeResin ? ' · Fastest Resin/Handmade Pre-Book' : ''
            }] ${cardMessage.trim()}`
          : undefined,
        customNameText:
          isPrimaryBoxLine && includeResin ? `Hamper + Handmade/Resin (${effectiveRecipient})` : undefined,
        imageUrl: resolveMediaUrl(p.images?.[0]?.url) ?? undefined,
      });
    });

    const addedCount = totalSelectedQty;
    setSelectedMap({});
    setBagFeedback({
      type: 'success',
      text: `${addedCount} item(s) added to your bag (${
        includeHamperWrap ? 'with Luxury Gift Box & Wrap' : 'no gift wrap'
      }).`,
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

  function getPartyTierObj() {
    return DECOR_SETUP_TIERS.find((t) => t.id === setupTier) ?? DECOR_SETUP_TIERS[0];
  }

  function getEffectiveEventType() {
    return eventType === 'Other' && customEventType.trim()
      ? customEventType.trim()
      : eventType;
  }

  function handlePartyWhatsAppQuote() {
    const tierObj = getPartyTierObj();
    const arrivalWindow = formatArrivalWindow(eventTime);
    const activeEventLabel = getEffectiveEventType();
    const cleanVenue = venue.trim() || 'Nanded';
    const notePart = decorNotes.trim() ? ` Theme notes: ${decorNotes.trim()}.` : '';
    const text = `Hi GiftSolutionOnline, I want ${activeEventLabel} decoration setup (${tierObj.name}) on ${eventDate} at ${eventTime} (Arrival: ${arrivalWindow}, Venue: ${cleanVenue}).${notePart} Please confirm setup charges.`;
    const digits = supportPhone ? supportPhone.replace(/\D/g, '').slice(-10) : '';
    const waBase = /^[6-9]\d{9}$/.test(digits) ? `https://wa.me/91${digits}` : 'https://wa.me/';
    void Linking.openURL(`${waBase}?text=${encodeURIComponent(text)}`);
  }

  function handleBookPartySetup() {
    setPartyError(null);
    setBagFeedback(null);
    if (venue.trim().length < 3) {
      const msg = 'Please enter your event venue / area in Nanded.';
      setPartyError(msg);
      if (Platform.OS !== 'web') Alert.alert('Venue Required', msg);
      return;
    }
    if (partyEntries.length === 0) {
      const msg =
        'Please select at least 1 party/gift item to combine with your setup, or tap "Confirm Setup Quote on WhatsApp" to book custom decoration only.';
      setPartyError(msg);
      if (Platform.OS !== 'web') Alert.alert('Select Items', msg);
      return;
    }
    const tierObj = getPartyTierObj();
    const arrivalWindow = formatArrivalWindow(eventTime);
    const activeEventLabel = getEffectiveEventType();
    const fullSetupNote = `[3-4 Hr Party Decor Setup] Event: ${activeEventLabel} | Package: ${tierObj.name} | Event: ${eventDate} ${eventTime} (Arrive ${arrivalWindow}) | Venue: ${venue.trim()}${
      decorNotes.trim() ? ` | Theme: ${decorNotes.trim()}` : ''
    }`;

    partyEntries.forEach(({ product: p, variant: v, quantity }, idx) => {
      addItem({
        variantId: v.id,
        productName: p.name,
        variantName: v.variantName,
        sku: v.sku,
        unitPrice: Number(v.discountPrice ?? v.sellingPrice),
        quantity,
        giftWrapRequired: false,
        giftMessage: idx === 0 ? fullSetupNote.slice(0, 280) : undefined,
        imageUrl: resolveMediaUrl(p.images?.[0]?.url) ?? undefined,
      });
    });
    setPartySelectedMap({});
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

  const activeEntryMap = mode === 'party' ? partySelectedMap : selectedMap;
  const setActiveEntryMap = mode === 'party' ? setPartySelectedMap : setSelectedMap;
  const activeEntries = mode === 'party' ? partyEntries : selectedEntries;
  const activeTotalQty = mode === 'party' ? partyTotalQty : totalSelectedQty;
  const activeStickyTotal = mode === 'party' ? partySelectedTotal : hamperEstimatedTotal;

  const renderSharedPickerCard = () => (
    <View style={[styles.card, isTwoColumn && mode === 'hamper' && styles.combineColLeft]}>
      <View style={styles.stepTwoHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle}>
            {mode === 'hamper'
              ? `1. Pick Gifts to Combine (${totalSelectedQty} added)`
              : `2. Pick Decor & Gift Items (${partyTotalQty} added)`}
          </Text>
          <Text style={styles.subText}>
            {mode === 'hamper'
              ? 'Tap + Add on any gifts below — adjust quantities or mix different items.'
              : 'Optional: Add balloons, decor or gifts for our team to bring & set up.'}
          </Text>
        </View>
        {activeEntries.length > 0 ? (
          <TouchableOpacity onPress={() => setActiveEntryMap({})}>
            <Text style={styles.trayClear}>Clear All</Text>
          </TouchableOpacity>
        ) : null}
      </View>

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

      <View style={styles.countMetaRow}>
        <Text style={styles.countMeta}>
          {totalProducts > 0
            ? `Showing ${(page - 1) * PICKER_PAGE_SIZE + 1}–${Math.min(
                (page - 1) * PICKER_PAGE_SIZE + stocked.length,
                totalProducts,
              )} of ${totalProducts} in-stock gifts`
            : '0 in-stock gifts'}
        </Text>
        {hasActiveFilters ? (
          <TouchableOpacity onPress={handleResetPickerFilters}>
            <Text style={styles.resetFilterLink}>Reset filters</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {loadingProducts ? (
        <ActivityIndicator color={COLORS.navy900} style={{ marginVertical: 18 }} />
      ) : stocked.length === 0 ? (
        <View style={styles.emptyFilterBox}>
          <Text style={styles.subText}>No in-stock gifts matched your search or filters.</Text>
          {hasActiveFilters ? (
            <TouchableOpacity onPress={handleResetPickerFilters} style={styles.resetBtn}>
              <Text style={styles.resetBtnText}>Show All Available Gifts</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : (
        stocked.map((p) => {
          const v = p.variants[0];
          if (!v) return null;
          const entryQty = activeEntryMap[v.id]?.quantity ?? 0;
          return (
            <CombineProductRow
              key={p.id}
              product={p}
              variant={v}
              quantity={entryQty}
              onAdd={() => addEntryTo(setActiveEntryMap, p, v)}
              onIncrement={() => incrementEntryIn(setActiveEntryMap, v.id)}
              onDecrement={() => decrementEntryIn(setActiveEntryMap, v.id)}
            />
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

      {mode === 'party' ? (
        <EventSetupFooterActions
          eventType={getEffectiveEventType()}
          eventDate={eventDate}
          eventTime={eventTime}
          venue={venue}
          setupTier={setupTier}
          selectedEntries={partyEntries}
          totalQty={partyTotalQty}
          selectedTotal={partySelectedTotal}
          errorText={partyError}
          onIncrementEntry={(vId) => incrementEntryIn(setPartySelectedMap, vId)}
          onDecrementEntry={(vId) => decrementEntryIn(setPartySelectedMap, vId)}
          onRemoveEntry={(vId) => removeEntryFrom(setPartySelectedMap, vId)}
          onClearAll={() => setPartySelectedMap({})}
          onWhatsAppQuote={handlePartyWhatsAppQuote}
          onBookSetup={handleBookPartySetup}
        />
      ) : null}
    </View>
  );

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
          isTwoColumn && styles.scrollWide,
          (mode === 'hamper' || mode === 'party') &&
            !isTwoColumn &&
            activeEntries.length > 0 && { paddingBottom: 92 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {mode === 'samples' ? (
          <DeliveredSampleShowcase
            initialCategory={sampleCategory}
            onUseSampleForQuote={handleUseSampleForQuote}
            onBuildComboFromSample={() => setMode('hamper')}
          />
        ) : mode === 'party' ? (
          <>
            <EventSetupHeroCard
              hasProducts={stocked.length > 0}
              onQuickPick={handleQuickPickPartyItems}
              onOpenSamples={() => {
                setSampleCategory('Party Decoration');
                setMode('samples');
              }}
            />
            <EventSetupStepBar
              totalQty={partyTotalQty}
              isTwoColumn={isTwoColumn}
              onJumpToStepOne={() =>
                scrollRef.current?.scrollTo({
                  y: Math.max(0, partyGridY + partyStepOneY - 8),
                  animated: true,
                })
              }
              onJumpToStepTwo={() =>
                scrollRef.current?.scrollTo({
                  y: Math.max(0, partyGridY + partyStepTwoY - 8),
                  animated: true,
                })
              }
            />
            <View
              onLayout={(e) => setPartyGridY(e.nativeEvent.layout.y)}
              style={[styles.combineGrid, isTwoColumn && styles.combineGridWide]}
            >
              <View
                onLayout={(e) => setPartyStepOneY(e.nativeEvent.layout.y)}
                style={isTwoColumn ? styles.partyColLeft : undefined}
              >
                <EventSetupStepOneCard
                  eventType={eventType}
                  onChangeEventType={setEventType}
                  customEventType={customEventType}
                  onChangeCustomEventType={setCustomEventType}
                  venue={venue}
                  onChangeVenue={(val) => {
                    setPartyError(null);
                    setVenue(val);
                  }}
                  eventDate={eventDate}
                  onChangeEventDate={setEventDate}
                  eventTime={eventTime}
                  onChangeEventTime={setEventTime}
                  setupTier={setupTier}
                  onChangeSetupTier={setSetupTier}
                  decorNotes={decorNotes}
                  onChangeDecorNotes={setDecorNotes}
                  errorText={partyError}
                />
              </View>
              <View
                onLayout={(e) => setPartyStepTwoY(e.nativeEvent.layout.y)}
                style={isTwoColumn ? styles.partyColRight : undefined}
              >
                {renderSharedPickerCard()}
              </View>
            </View>
          </>
        ) : mode === 'hamper' ? (
          <>
            <CombineHeroCard
              hasProducts={stocked.length > 0}
              onQuickPick={handleQuickPickCombo}
              onOpenSamples={() => {
                setSampleCategory('All');
                setMode('samples');
              }}
            />
            <CombineStepBar
              totalQty={totalSelectedQty}
              isTwoColumn={isTwoColumn}
              onJumpToPreview={() =>
                scrollRef.current?.scrollTo({
                  y: Math.max(0, combineGridY + stepTwoY - 8),
                  animated: true,
                })
              }
            />
            <View
              onLayout={(e) => setCombineGridY(e.nativeEvent.layout.y)}
              style={[styles.combineGrid, isTwoColumn && styles.combineGridWide]}
            >
              {renderSharedPickerCard()}

              <View
                onLayout={(e) => setStepTwoY(e.nativeEvent.layout.y)}
                style={isTwoColumn ? styles.combineColRight : undefined}
              >
                <CombineStepTwoPanel
                  selectedEntries={selectedEntries}
                  itemsSubtotal={selectedTotal}
                  totalQty={totalSelectedQty}
                  recipient={recipient}
                  customRecipient={customRecipient}
                  onSelectRecipient={setRecipient}
                  onChangeCustomRecipient={setCustomRecipient}
                  targetDateLabel={targetDateLabel}
                  onChangeTargetDateLabel={setTargetDateLabel}
                  cardMessage={cardMessage}
                  onChangeCardMessage={setCardMessage}
                  includeHamperWrap={includeHamperWrap}
                  onToggleHamperWrap={setIncludeHamperWrap}
                  includeResin={includeResin}
                  onToggleResin={setIncludeResin}
                  onIncrementEntry={(vId) => incrementEntryIn(setSelectedMap, vId)}
                  onDecrementEntry={(vId) => decrementEntryIn(setSelectedMap, vId)}
                  onRemoveEntry={(vId) => removeEntryFrom(setSelectedMap, vId)}
                  onClearAll={() => setSelectedMap({})}
                  onQuickPick={handleQuickPickCombo}
                  onAddToBag={handleAddHamperToCart}
                  onGoToCart={() => navigation.navigate('CartTab')}
                  bagFeedback={bagFeedback}
                />
              </View>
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
      {(mode === 'hamper' || mode === 'party') && !isTwoColumn && activeEntries.length > 0 ? (
        <View style={styles.stickyFooter}>
          <View style={{ flex: 1 }}>
            <Text style={styles.stickyCount}>
              {activeTotalQty} item{activeTotalQty > 1 ? 's' : ''} selected
              {mode === 'hamper' && includeHamperWrap ? ' (incl. wrap)' : ''}
            </Text>
            <Text style={styles.stickyTotal}>₹{activeStickyTotal}</Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              if (mode === 'hamper' && stepTwoY > 0) {
                scrollRef.current?.scrollTo({
                  y: Math.max(0, combineGridY + stepTwoY - 8),
                  animated: true,
                });
              } else {
                scrollRef.current?.scrollToEnd({ animated: true });
              }
            }}
            style={styles.stickyBtn}
          >
            <Text style={styles.stickyBtnText}>
              {mode === 'party' ? 'Review & Book ↓' : 'Preview & Finish ↓'}
            </Text>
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
  scrollWide: {
    maxWidth: 1120,
  },
  combineGrid: {
    gap: 14,
  },
  combineGridWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  combineColLeft: {
    flex: 3,
    minWidth: 0,
  },
  combineColRight: {
    flex: 2,
    minWidth: 0,
  },
  partyColLeft: {
    flex: 2,
    minWidth: 0,
  },
  partyColRight: {
    flex: 3,
    minWidth: 0,
  },
  countMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  resetFilterLink: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.gold700,
    textDecorationLine: 'underline',
  },
  emptyFilterBox: {
    paddingVertical: 16,
    alignItems: 'center',
    gap: 10,
  },
  resetBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  resetBtnText: {
    color: COLORS.gold400,
    fontSize: 12,
    fontWeight: '800',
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
  stepTwoHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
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
    color: COLORS.navy900,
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
