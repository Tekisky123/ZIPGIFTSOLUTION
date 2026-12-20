'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { INDIAN_STATES } from '@gso/shared';
import { StatusBadge } from '@gso/ui';
import { StorefrontNavbar } from '../../components/StorefrontNavbar';
import type { HoverCategoryItem } from '../../components/CategoryHoverDropdown';
import { WebCategoryPicker } from '../../components/WebCategoryPicker';
import { WebAiGiftStudio } from '../../components/WebAiGiftStudio';
import {
  CustomSampleShowcase,
  type StudioSampleItem,
} from '../../components/CustomSampleShowcase';
import { customerApiFetch } from '../../lib/api';
import { useCartStore } from '../../stores/cart-store';
import { useCustomerAuthStore } from '../../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

interface CatalogProduct {
  id: string;
  name: string;
  slug: string;
  isCustomizable: boolean;
  category: { id: string; name: string };
  variants: Array<{
    id: string;
    variantName: string;
    sellingPrice: string;
    discountPrice: string | null;
    mrp: string;
    inventoryBalances?: Array<{ availableQty: string | number }>;
  }>;
}

interface CustomerQuoteRow {
  id: string;
  quoteNumber: string;
  recipientType: string;
  contactPhone: string;
  deliveryAddress: string;
  targetDeliveryDate: string | null;
  referenceImageUrls: string[];
  instagramUrl: string | null;
  customerNotes: string | null;
  status: 'PENDING_QUOTE' | 'QUOTED_APPROVED' | 'CONVERTED_TO_ORDER' | 'REJECTED';
  approvedAmount: string | null;
  adminEstimateNote: string | null;
  createdAt: string;
  order: { id: string; orderNumber: string; status: string } | null;
}

const SURPRISE_RECIPIENTS = [
  'Wife / Anniversary Surprise',
  'Husband Surprise',
  'Girlfriend / Girl Surprise',
  'Boyfriend / Boy Surprise',
  'Best Friend Birthday',
  'Kids / Baby Gift',
  'Others',
] as const;

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function CustomHamperPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user, accessToken } = useCustomerAuthStore();
  const { addItem, setOrderNotes, setPreferredScheduledDate } = useCartStore();

  const todayIso = getLocalIsoDate(0);
  const tomorrowIso = getLocalIsoDate(1);

  const [mode, setMode] = useState<'COMBO' | 'REFERENCE_QUOTE' | 'SAMPLES'>('COMBO');
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [pickerCategories, setPickerCategories] = useState<HoverCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickerSearch, setPickerSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pickerCategory, setPickerCategory] = useState('');
  const [pickerBudget, setPickerBudget] = useState<'all' | 'u500' | '500to1k' | '1kplus'>('all');
  const [pickerPage, setPickerPage] = useState(1);
  const [pickerTotalPages, setPickerTotalPages] = useState(1);
  const [pickerTotalCount, setPickerTotalCount] = useState(0);

  // Shared / Combo State
  const [recipientType, setRecipientType] = useState<string>(SURPRISE_RECIPIENTS[0]);
  const [customRecipientLabel, setCustomRecipientLabel] = useState('');
  const [selectedMap, setSelectedMap] = useState<Record<string, CatalogProduct>>({});
  const [includeResinOrHandmade, setIncludeResinOrHandmade] = useState(true);
  const [includeHamperWrap, setIncludeHamperWrap] = useState(true);
  const [hamperCardMessage, setHamperCardMessage] = useState('');
  const [hamperDate, setHamperDate] = useState(tomorrowIso);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Custom Reference Upload & Quote Request State (Requires Customer Sign-In)
  const [contactPhone, setContactPhone] = useState(user?.phone ?? '');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [pincode, setPincode] = useState('431601');
  const [city, setCity] = useState('Nanded');
  const [stateCode, setStateCode] = useState('27');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [referenceImageUrls, setReferenceImageUrls] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Customer's existing quote requests + Confirm/Pay state
  const [myQuotes, setMyQuotes] = useState<CustomerQuoteRow[]>([]);
  const [confirmPaymentMode, setConfirmPaymentMode] = useState<Record<string, 'ONLINE' | 'COD'>>({});
  const [confirmingQuoteId, setConfirmingQuoteId] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setContactPhone((prev) => prev || user.phone || '');
    }
  }, [user]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(pickerSearch.trim()), 250);
    return () => window.clearTimeout(t);
  }, [pickerSearch]);

  useEffect(() => {
    fetch(`${API_BASE}/catalog/categories`)
      .then((r) => r.json())
      .then((j: { success: boolean; data?: HoverCategoryItem[] }) => {
        if (j.success && j.data) {
          setPickerCategories(j.data);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({
      status: 'ACTIVE',
      inStockOnly: 'true',
      page: String(pickerPage),
      limit: '5',
    });
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (pickerCategory) params.set('categoryId', pickerCategory);
    if (pickerBudget === 'u500') {
      params.set('maxPrice', '499');
    } else if (pickerBudget === '500to1k') {
      params.set('minPrice', '500');
      params.set('maxPrice', '1000');
    } else if (pickerBudget === '1kplus') {
      params.set('minPrice', '1001');
    }

    setLoading(true);
    fetch(`${API_BASE}/catalog/products?${params.toString()}`)
      .then((r) => r.json())
      .then(
        (j: {
          success: boolean;
          data?: CatalogProduct[];
          meta?: { total?: number; totalPages?: number };
        }) => {
          if (j.success && j.data) {
            setProducts(j.data);
            setPickerTotalCount(j.meta?.total ?? j.data.length);
            setPickerTotalPages(Math.max(1, j.meta?.totalPages ?? 1));
          }
        },
      )
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [pickerPage, debouncedSearch, pickerCategory, pickerBudget]);

  async function loadMyQuotes() {
    if (!accessToken) return;
    try {
      const json = await customerApiFetch<CustomerQuoteRow[]>('/storefront/custom-quotes');
      if (json.success && json.data) setMyQuotes(json.data);
    } catch {
      // Ignore network error on background load
    }
  }

  useEffect(() => {
    void loadMyQuotes();
  }, [accessToken]);

  const stockedProducts = products.filter((p) => {
    const v = p.variants[0];
    if (!v) return false;
    const avail = v.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0;
    return avail > 0;
  });

  function toggleComboProduct(product: CatalogProduct) {
    const vId = product.variants[0]?.id;
    if (!vId) return;
    setError(null);
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[vId]) {
        delete next[vId];
      } else {
        next[vId] = product;
      }
      return next;
    });
  }

  function suggestComboForRecipient(targetRecipient: string) {
    setError(null);
    if (stockedProducts.length === 0) return;
    const keywords = targetRecipient.toLowerCase();
    const matched = stockedProducts.filter((p) => {
      const text = `${p.name} ${p.category.name}`.toLowerCase();
      if (keywords.includes('wife') || keywords.includes('girl')) {
        return /teddy|crystal|frame|perfume|hamper|watch/.test(text);
      }
      if (keywords.includes('husband') || keywords.includes('boy')) {
        return /watch|perfume|frame|hamper|mug/.test(text);
      }
      return /birthday|hamper|teddy|frame|gift/.test(text);
    });
    const picks = (matched.length >= 2 ? matched : stockedProducts).slice(0, 2);
    const nextMap: Record<string, CatalogProduct> = {};
    for (const p of picks) {
      if (p.variants[0]) nextMap[p.variants[0].id] = p;
    }
    setSelectedMap(nextMap);
  }

  const chosenProducts = Object.values(selectedMap);
  const itemsSubtotal = chosenProducts.reduce((sum, p) => {
    const v = p.variants[0]!;
    return sum + Number(v.discountPrice ?? v.sellingPrice);
  }, 0);
  const hamperTotal = chosenProducts.length > 0 ? itemsSubtotal + (includeHamperWrap ? 49 : 0) : 0;

  function requireSignInRedirect() {
    router.push('/login?next=%2Fcustom-hamper');
  }

  async function handleFileSelection(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    if (!user || !accessToken) {
      e.target.value = '';
      requireSignInRedirect();
      return;
    }

    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    if (referenceImageUrls.length + files.length > 5) {
      setError('You can upload up to 5 reference images per custom hamper request.');
      e.target.value = '';
      return;
    }

    setUploadingImage(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Failed to read image'));
          reader.readAsDataURL(file);
        });

        const json = await customerApiFetch<{ url: string }>('/storefront/custom-quotes/upload', {
          method: 'POST',
          body: JSON.stringify({ dataUrl }),
        });
        if (json.sessionExpired) {
          requireSignInRedirect();
          return;
        }
        if (!json.success || !json.data) {
          setError(json.error?.message ?? 'Image upload failed');
          return;
        }
        uploaded.push(json.data.url);
      }
      setReferenceImageUrls((prev) => [...prev, ...uploaded]);
    } catch {
      setError('Unable to upload reference image. Check file size (max 4 MB, JPG/PNG/WebP).');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  }

  async function handleSubmitCustomQuote(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!user || !accessToken) {
      requireSignInRedirect();
      return;
    }

    const normalizedPhone = contactPhone.replace(/\s+/g, '').trim();
    if (!/^(\+91)?[6-9]\d{9}$/.test(normalizedPhone)) {
      setError('Please enter a valid 10-digit Indian mobile number so we can call/WhatsApp your estimate.');
      return;
    }

    if (deliveryAddress.trim().length < 5) {
      setError('Please enter your delivery address (at least 5 characters) for this hamper.');
      return;
    }

    if (
      referenceImageUrls.length === 0 &&
      !instagramUrl.trim() &&
      !hamperCardMessage.trim() &&
      chosenProducts.length === 0
    ) {
      setError('Please upload at least 1 reference photo, paste an Instagram video/reel link, or describe your hamper.');
      return;
    }

    const effectiveRecipient =
      recipientType === 'Others' && customRecipientLabel.trim()
        ? customRecipientLabel.trim()
        : recipientType;

    setSubmittingQuote(true);
    try {
      const json = await customerApiFetch<CustomerQuoteRow>('/storefront/custom-quotes', {
        method: 'POST',
        body: JSON.stringify({
          recipientType: effectiveRecipient,
          contactPhone: normalizedPhone,
          deliveryAddress: `${deliveryAddress.trim()}, ${city.trim()} - ${pincode.trim()}`,
          targetDeliveryDate: hamperDate || undefined,
          referenceImageUrls,
          instagramUrl: instagramUrl.trim() || undefined,
          selectedItems: chosenProducts.map((p) => ({
            variantId: p.variants[0]!.id,
            productName: p.name,
            quantity: 1,
            unitPrice: Number(p.variants[0]!.discountPrice ?? p.variants[0]!.sellingPrice),
          })),
          customerNotes:
            `${includeResinOrHandmade ? '[Resin Art / Handmade Pre-Booking] ' : ''}${hamperCardMessage.trim()}`.trim() ||
            undefined,
        }),
      });
      if (json.sessionExpired) {
        requireSignInRedirect();
        return;
      }
      if (!json.success || !json.data) {
        const fieldMsg = json.error?.details?.fieldErrors
          ? Object.values(json.error.details.fieldErrors).flat()[0]
          : undefined;
        setError(fieldMsg ?? json.error?.message ?? 'Could not submit quote request.');
        return;
      }

      setSuccessMsg(
        `Quote Request ${json.data.quoteNumber} submitted! Our team will review your photos/Instagram link and contact you via call or WhatsApp with the price estimate.`,
      );
      setReferenceImageUrls([]);
      setInstagramUrl('');
      setHamperCardMessage('');
      await loadMyQuotes();
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setSubmittingQuote(false);
    }
  }

  function handleAddCustomHamperToCart(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (chosenProducts.length === 0) {
      setError('Please select at least 1 in-stock gift item from the list to build your hamper.');
      return;
    }

    const effectiveRecipient =
      recipientType === 'Others' && customRecipientLabel.trim()
        ? customRecipientLabel.trim()
        : recipientType;

    const comboSummary = `[Custom Hamper / 1-Day Delivery] For: ${effectiveRecipient}${
      includeResinOrHandmade ? ' | Includes Resin Art / Handmade Pre-Booking' : ''
    }${hamperCardMessage.trim() ? ` | Card: ${hamperCardMessage.trim()}` : ''}`;

    chosenProducts.forEach((prod, idx) => {
      const v = prod.variants[0]!;
      addItem({
        variantId: v.id,
        productName: prod.name,
        variantName: v.variantName,
        unitPrice: Number(v.discountPrice ?? v.sellingPrice),
        quantity: 1,
        giftMessage:
          idx === 0 ? hamperCardMessage.trim() || `Surprise for ${effectiveRecipient}` : undefined,
        customNameText:
          idx === 0 && includeResinOrHandmade
            ? `Hamper + Handmade/Resin (${effectiveRecipient})`
            : undefined,
        giftWrapRequired: idx === 0 && includeHamperWrap,
      });
    });

    setOrderNotes(comboSummary.slice(0, 300));
    setPreferredScheduledDate(hamperDate);
    router.push('/cart');
  }

  async function handleConfirmApprovedQuote(quote: CustomerQuoteRow) {
    if (!user || !accessToken) {
      requireSignInRedirect();
      return;
    }
    setError(null);
    const normalizedPhone = (contactPhone || quote.contactPhone || user.phone || '')
      .replace(/\s+/g, '')
      .trim();
    if (!/^(\+91)?[6-9]\d{9}$/.test(normalizedPhone)) {
      setError('Please enter a valid 10-digit Indian mobile number to confirm order.');
      return;
    }
    const addrLine = deliveryAddress.trim() || quote.deliveryAddress;
    if (addrLine.length < 3) {
      setError('Please enter your delivery street address.');
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      setError('Please enter a valid 6-digit Indian pincode.');
      return;
    }

    const stateObj = INDIAN_STATES.find((s) => s.code === stateCode);
    setConfirmingQuoteId(quote.id);
    try {
      const json = await customerApiFetch<{ orderNumber: string }>(
        `/storefront/custom-quotes/${quote.id}/confirm-order`,
        {
          method: 'POST',
          body: JSON.stringify({
            paymentMode: confirmPaymentMode[quote.id] ?? 'ONLINE',
            shippingAddress: {
              label: 'Custom Quote Delivery',
              recipientName: user.fullName,
              phone: normalizedPhone,
              line1: addrLine.slice(0, 250),
              city: city.trim() || 'Nanded',
              state: stateObj?.name ?? 'Maharashtra',
              stateCode,
              pincode: pincode.trim(),
            },
          }),
        },
      );
      if (json.sessionExpired) {
        requireSignInRedirect();
        return;
      }
      if (!json.success || !json.data) {
        setError(json.error?.message ?? 'Could not confirm quote order.');
        return;
      }
      router.push(`/track?order=${encodeURIComponent(json.data.orderNumber)}`);
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setConfirmingQuoteId(null);
    }
  }

  return (
    <>
      <StorefrontNavbar subtitle="Custom Hamper & Resin Studio" />
      <main className="mx-auto max-w-6xl overflow-x-hidden px-3 py-5 pb-24 sm:px-4 sm:py-6 sm:pb-24">
        <div className="rounded-2xl bg-navy-900 p-4 text-white ring-1 ring-gold-500/40 sm:p-6">
        <span className="inline-block rounded-full bg-gold-500/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gold-400 sm:text-xs">
          1-Day Express Delivery · Custom Quote or Instant Combo
        </span>
        <h1 className="mt-3 text-xl font-extrabold leading-tight sm:text-3xl">
          Customize Your Gift Hamper, Greeting Card &amp; Resin Art
        </h1>
        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-200 sm:text-sm">
          Upload reference photos or an Instagram reel/video for a bespoke estimate (our team reviews &amp; calls/WhatsApps your price to approve &amp; pay), OR pick instant stocked products to pack together.
        </p>

        {/* Clean Segregated Mode Switcher */}
        <div className="mt-5 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={() => {
              setMode('COMBO');
              setError(null);
            }}
            className={`w-full rounded-xl px-4 py-2.5 text-center text-xs font-bold transition sm:w-auto sm:py-2 ${
              mode === 'COMBO'
                ? 'bg-gold-500 text-navy-950 shadow'
                : 'border border-white/25 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Combine Stocked Products Instantly
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('REFERENCE_QUOTE');
              setError(null);
            }}
            className={`w-full rounded-xl px-4 py-2.5 text-center text-xs font-bold transition sm:w-auto sm:py-2 ${
              mode === 'REFERENCE_QUOTE'
                ? 'bg-gold-500 text-navy-950 shadow'
                : 'border border-white/25 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Upload Photos / Instagram Video for Estimate
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('SAMPLES');
              setError(null);
            }}
            className={`w-full rounded-xl px-4 py-2.5 text-center text-xs font-bold transition sm:w-auto sm:py-2 ${
              mode === 'SAMPLES'
                ? 'bg-gold-500 text-navy-950 shadow'
                : 'border border-white/25 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Our Sample Images &amp; Video
          </button>
        </div>
      </div>

      {error ? (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      ) : null}
      {successMsg ? (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
          {successMsg}
        </div>
      ) : null}

      <WebAiGiftStudio defaultTool="combo" />

      {/* Signed-in Customer's Active Quote Estimates & Approvals (Completed orders live in /account) */}
      {(() => {
        const activeQuotes = myQuotes.filter(
          (q) => q.status === 'PENDING_QUOTE' || q.status === 'QUOTED_APPROVED',
        );
        if (!user || activeQuotes.length === 0) return null;
        return (
          <section className="mt-6 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gold-400/70 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-navy-900">
                Pending &amp; Approved Quote Estimates ({activeQuotes.length})
              </h2>
              <Link href="/account" className="text-xs font-semibold text-navy-900 hover:underline">
                View Completed Orders →
              </Link>
            </div>
            <div className="mt-4 space-y-4">
              {activeQuotes.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-sm font-bold text-navy-900">
                      {q.quoteNumber}
                    </span>{' '}
                    · <span className="font-semibold text-slate-700">{q.recipientType}</span>
                  </div>
                  <StatusBadge
                    label={
                      q.status === 'QUOTED_APPROVED'
                        ? `Approved: ₹${q.approvedAmount} — Ready to Confirm`
                        : q.status === 'CONVERTED_TO_ORDER'
                          ? `Ordered (${q.order?.orderNumber ?? ''})`
                          : q.status === 'REJECTED'
                            ? 'Rejected'
                            : 'Awaiting Store Estimate'
                    }
                    tone={
                      q.status === 'QUOTED_APPROVED' || q.status === 'CONVERTED_TO_ORDER'
                        ? 'success'
                        : q.status === 'REJECTED'
                          ? 'danger'
                          : 'brand'
                    }
                  />
                </div>

                {q.referenceImageUrls.length > 0 || q.instagramUrl ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {q.referenceImageUrls.map((url, idx) => (
                      <a key={idx} href={url} target="_blank" rel="noreferrer">
                        <img
                          src={url}
                          alt={`Ref ${idx + 1}`}
                          className="h-14 w-14 rounded-lg border border-slate-200 object-cover"
                        />
                      </a>
                    ))}
                    {q.instagramUrl ? (
                      <a
                        href={q.instagramUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-navy-900 underline"
                      >
                        Instagram Video Link →
                      </a>
                    ) : null}
                  </div>
                ) : null}

                {q.status === 'QUOTED_APPROVED' && q.approvedAmount ? (
                  <div className="mt-3 rounded-xl border border-gold-500/60 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-gold-700">
                          Confirmed Price From Store
                        </div>
                        <div className="text-xl font-extrabold text-navy-900">
                          ₹{q.approvedAmount}
                        </div>
                        {q.adminEstimateNote ? (
                          <p className="mt-1 text-slate-600">{q.adminEstimateNote}</p>
                        ) : null}
                      </div>
                      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                        <select
                          value={confirmPaymentMode[q.id] ?? 'ONLINE'}
                          onChange={(e) =>
                            setConfirmPaymentMode((prev) => ({
                              ...prev,
                              [q.id]: e.target.value as 'ONLINE' | 'COD',
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy-900 sm:w-auto"
                        >
                          <option value="ONLINE">Pay Online (UPI / Card / Razorpay)</option>
                          <option value="COD">Cash on Delivery (COD)</option>
                        </select>
                        <button
                          type="button"
                          disabled={confirmingQuoteId === q.id}
                          onClick={() => void handleConfirmApprovedQuote(q)}
                          className="w-full rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-50 sm:w-auto"
                        >
                          {confirmingQuoteId === q.id
                            ? 'Confirming...'
                            : `Confirm & Place Order (₹${q.approvedAmount}) →`}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : q.status === 'CONVERTED_TO_ORDER' && q.order ? (
                  <div className="mt-2">
                    <Link
                      href={`/track?order=${encodeURIComponent(q.order.orderNumber)}`}
                      className="font-bold text-navy-900 underline hover:text-gold-600"
                    >
                      Track Order {q.order.orderNumber} →
                    </Link>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
        );
      })()}

      {mode === 'SAMPLES' ? (
        <CustomSampleShowcase
          onUseSampleForQuote={(sample: StudioSampleItem) => {
            if (sample.mediaType !== 'VIDEO') {
              const absUrl =
                typeof window !== 'undefined' && sample.imageUrl.startsWith('/')
                  ? `${window.location.origin}${sample.imageUrl}`
                  : sample.imageUrl;
              setReferenceImageUrls((prev) =>
                prev.includes(absUrl) ? prev : [...prev.slice(0, 4), absUrl],
              );
            } else if (sample.thumbnailUrl) {
              const absThumb =
                typeof window !== 'undefined' && sample.thumbnailUrl.startsWith('/')
                  ? `${window.location.origin}${sample.thumbnailUrl}`
                  : sample.thumbnailUrl;
              setReferenceImageUrls((prev) =>
                prev.includes(absThumb) ? prev : [...prev.slice(0, 4), absThumb],
              );
            }
            if (sample.instagramUrl) {
              setInstagramUrl(sample.instagramUrl);
            }
            setHamperCardMessage((prev) => (prev.trim() ? prev : sample.suggestedNote));
            setMode('REFERENCE_QUOTE');
            setError(null);
          }}
          onBuildComboFromSample={() => {
            setMode('COMBO');
            setError(null);
          }}
        />
      ) : mode === 'REFERENCE_QUOTE' ? (
        <section className="mt-6 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 sm:p-6">
          {!user || !accessToken ? (
            <div className="rounded-xl border border-gold-400/60 bg-gold-50 p-6 text-center">
              <h2 className="text-lg font-extrabold text-navy-900">
                Sign In Required to Upload Reference Photos &amp; Request Quote
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-xs text-slate-700">
                To upload custom gift images or an Instagram reel link and receive your approved ₹ estimate from our Nanded studio on WhatsApp/Call, please sign in or create an account first.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <Link
                  href="/login?next=%2Fcustom-hamper"
                  className="rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
                >
                  Sign In to Upload &amp; Request Estimate
                </Link>
                <Link
                  href="/register?next=%2Fcustom-hamper"
                  className="rounded-xl border border-navy-900 bg-white px-5 py-2.5 text-xs font-bold text-navy-900 hover:bg-slate-50"
                >
                  Create New Account
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitCustomQuote} className="grid gap-6 md:grid-cols-2">
              <div className="min-w-0 space-y-4">
                <h2 className="text-base font-bold text-navy-900">
                  1. Upload Reference Images &amp; Instagram Video
                </h2>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-navy-900">
                    Reference Photos (Up to 5 images, max 4 MB each)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => void handleFileSelection(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full rounded-xl border-2 border-dashed border-gold-500/70 bg-gold-50/50 px-4 py-6 text-xs font-bold text-navy-900 hover:bg-gold-50"
                  >
                    {uploadingImage
                      ? 'Uploading photo...'
                      : '+ Click to Upload Reference Photos (JPG / PNG / WebP)'}
                  </button>
                  {referenceImageUrls.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {referenceImageUrls.map((url, idx) => (
                        <div key={idx} className="relative">
                          <img
                            src={url}
                            alt={`Reference ${idx + 1}`}
                            className="h-20 w-20 rounded-lg border border-slate-200 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setReferenceImageUrls((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="mt-1 block w-full text-center text-[11px] font-semibold text-rose-600 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">
                    Instagram Reel / Video Reference Link (Optional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://www.instagram.com/reel/..."
                    value={instagramUrl}
                    onChange={(e) => setInstagramUrl(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
                  />
                </div>

                <label className="flex items-center gap-2 rounded-xl border border-gold-400/60 bg-gold-50 p-3 text-xs font-semibold text-navy-900">
                  <input
                    type="checkbox"
                    checked={includeResinOrHandmade}
                    onChange={(e) => setIncludeResinOrHandmade(e.target.checked)}
                  />
                  Include Custom Resin Art / Handmade Pre-Booking (1-Day Express)
                </label>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">
                    Custom Hamper / Greeting Card Instructions
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Describe exact colors, names to print, budget range, resin art style, or card message..."
                    value={hamperCardMessage}
                    onChange={(e) => setHamperCardMessage(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
                  />
                </div>
              </div>

              <div className="min-w-0 space-y-4">
                <h2 className="text-base font-bold text-navy-900">
                  2. Address &amp; Contact for Price Estimate
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Surprise For / Occasion
                    </label>
                    <select
                      value={recipientType}
                      onChange={(e) => setRecipientType(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
                    >
                      {SURPRISE_RECIPIENTS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    {recipientType === 'Others' && (
                      <input
                        type="text"
                        placeholder="Specify recipient or occasion (e.g. Parents, Teacher, Colleague)"
                        value={customRecipientLabel}
                        onChange={(e) => setCustomRecipientLabel(e.target.value)}
                        className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
                      />
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Target Delivery Date
                    </label>
                    <input
                      type="date"
                      min={todayIso}
                      value={hamperDate}
                      onChange={(e) => setHamperDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">
                    10-digit Mobile Number (Call / WhatsApp Estimate) *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. 9876543210"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">
                    Delivery Address (House / Street / Area) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Summaiya Nagar, Nanded"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    placeholder="City"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <select
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    className="min-w-0 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="Pincode"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
                  Once submitted, our studio calls/WhatsApps you with the exact estimate and unlocks the approved ₹ amount right inside your account to pay &amp; confirm.
                </div>

                <button
                  type="submit"
                  disabled={submittingQuote || uploadingImage}
                  className="w-full rounded-xl bg-navy-900 py-3 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800 disabled:opacity-50"
                >
                  {submittingQuote
                    ? 'Submitting Reference Request...'
                    : 'Submit Photos & Request Price Estimate →'}
                </button>
              </div>
            </form>
          )}
        </section>
      ) : (
        <form onSubmit={handleAddCustomHamperToCart} className="mt-6 grid gap-6 lg:grid-cols-5">
          {/* Left: Product Picker */}
          <section className="min-w-0 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 sm:p-6 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-navy-900">
                  Step 1: Select Products to Combine ({chosenProducts.length} selected)
                </h2>
                <p className="text-xs text-slate-500">
                  Tick the items you want packed together inside your custom gift hamper.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => suggestComboForRecipient(recipientType)}
                  className="rounded-lg bg-gold-100 px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-gold-400"
                >
                  Quick-Pick Combo
                </button>
                {chosenProducts.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSelectedMap({})}
                    className="text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Clear All
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-3 space-y-2.5 border-b border-slate-100 pb-3">
              <WebCategoryPicker
                categories={pickerCategories}
                value={pickerCategory}
                onChange={(nextCatId) => {
                  setPickerCategory(nextCatId);
                  setPickerPage(1);
                }}
              />
              <input
                type="search"
                placeholder="Search gifts by name or keyword..."
                value={pickerSearch}
                onChange={(e) => {
                  setPickerSearch(e.target.value);
                  setPickerPage(1);
                }}
                className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3.5 py-2 text-xs text-navy-900 focus:border-gold-500 focus:bg-white focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Any Price' },
                    { id: 'u500', label: 'Under ₹500' },
                    { id: '500to1k', label: '₹500–₹1,000' },
                    { id: '1kplus', label: '₹1,000+' },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setPickerBudget(b.id);
                      setPickerPage(1);
                    }}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      pickerBudget === b.id
                        ? 'border-gold-500 bg-navy-900 text-gold-400'
                        : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3">
              {loading ? (
                <p className="py-6 text-center text-sm text-slate-500">Loading available gifts...</p>
              ) : stockedProducts.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No in-stock gifts match this filter. Clear search or filters to browse all gifts.
                </p>
              ) : (
                <>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                    <span>
                      Showing {(pickerPage - 1) * 5 + 1}–
                      {Math.min((pickerPage - 1) * 5 + stockedProducts.length, pickerTotalCount)} of{' '}
                      {pickerTotalCount} in-stock gifts
                    </span>
                    {chosenProducts.length > 0 ? (
                      <span className="font-bold text-navy-900">
                        {chosenProducts.length} selected for hamper
                      </span>
                    ) : null}
                  </div>
                  <div className="max-h-[410px] space-y-2.5 overflow-y-auto pr-1">
                    {stockedProducts.map((p) => {
                      const v = p.variants[0]!;
                      const checked = Boolean(selectedMap[v.id]);
                      const price = v.discountPrice ?? v.sellingPrice;
                      const avail =
                        v.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0;
                      return (
                        <label
                          key={v.id}
                          className={`flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                            checked
                              ? 'border-gold-500 bg-navy-900 text-white shadow-sm'
                              : 'border-slate-200 bg-white text-navy-900 hover:border-gold-400 hover:bg-gold-50'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleComboProduct(p)}
                              className="shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-bold">{p.name}</div>
                              <div
                                className={`truncate text-xs ${
                                  checked ? 'text-gold-100' : 'text-slate-500'
                                }`}
                              >
                                {p.category.name} · {avail} in stock
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div
                              className={`text-sm font-extrabold ${
                                checked ? 'text-gold-400' : 'text-navy-900'
                              }`}
                            >
                              ₹{price}
                            </div>
                            <StatusBadge
                              label={checked ? 'Selected' : 'Add'}
                              tone={checked ? 'brand' : 'neutral'}
                            />
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  {pickerTotalPages > 1 ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                      <button
                        type="button"
                        disabled={pickerPage <= 1}
                        onClick={() => setPickerPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-40"
                      >
                        ← Previous
                      </button>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: Math.min(pickerTotalPages, 5) }, (_, idx) => {
                          const startPage = Math.max(
                            1,
                            Math.min(pickerPage - 2, pickerTotalPages - 4),
                          );
                          const pNum = startPage + idx;
                          if (pNum > pickerTotalPages) return null;
                          return (
                            <button
                              key={pNum}
                              type="button"
                              onClick={() => setPickerPage(pNum)}
                              className={`h-7 min-w-[28px] rounded-lg px-2 text-xs font-bold transition ${
                                pickerPage === pNum
                                  ? 'bg-navy-900 text-gold-400'
                                  : 'border border-slate-200 text-navy-900 hover:bg-gold-50'
                              }`}
                            >
                              {pNum}
                            </button>
                          );
                        })}
                        <span className="ml-1.5 text-[11px] font-medium text-slate-500">
                          of {pickerTotalPages}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={pickerPage >= pickerTotalPages}
                        onClick={() => setPickerPage((p) => Math.min(pickerTotalPages, p + 1))}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Next →
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </section>

          {/* Right: Surprise Recipient, Card & 1-Day Delivery */}
          <section className="min-w-0 space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 sm:p-6 lg:col-span-2">
            <h2 className="text-base font-bold text-navy-900">
              Step 2: Customisation &amp; 1-Day Delivery
            </h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-navy-900">
                Surprise For / Occasion
              </label>
              <select
                value={recipientType}
                onChange={(e) => setRecipientType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy-900"
              >
                {SURPRISE_RECIPIENTS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              {recipientType === 'Others' && (
                <input
                  type="text"
                  placeholder="Specify recipient or occasion (e.g. Parents, Teacher, Office Farewell)"
                  value={customRecipientLabel}
                  onChange={(e) => setCustomRecipientLabel(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy-900"
                />
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-navy-900">
                Target Delivery Date (1-Day Express)
              </label>
              <input
                type="date"
                min={todayIso}
                value={hamperDate}
                onChange={(e) => setHamperDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy-900"
              />
            </div>
            <label className="flex items-start gap-2.5 rounded-xl border border-gold-400/60 bg-gold-50 p-3 text-xs font-semibold text-navy-900">
              <input
                type="checkbox"
                checked={includeResinOrHandmade}
                onChange={(e) => setIncludeResinOrHandmade(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Include Custom Resin Art / Handmade Keepsake Pre-Booking (Delivered in 1 Day)
              </span>
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-xs font-semibold text-navy-900">
              <input
                type="checkbox"
                checked={includeHamperWrap}
                onChange={(e) => setIncludeHamperWrap(e.target.checked)}
              />
              <span>Pack as Luxury Gift Hamper Box &amp; Ribbon Wrap (+₹49)</span>
            </label>
            <div>
              <label className="mb-1 block text-xs font-semibold text-navy-900">
                Greeting Card Message &amp; Resin Art Instructions
              </label>
              <textarea
                rows={3}
                placeholder="Write your heartfelt card message, custom name to print, or resin art color preference..."
                value={hamperCardMessage}
                onChange={(e) => setHamperCardMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy-900"
              />
            </div>
            <div className="space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>Selected Items ({chosenProducts.length}):</span>
                <span className="font-semibold text-navy-900">₹{itemsSubtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Hamper Box &amp; Gift Wrap:</span>
                <span className="font-semibold text-navy-900">
                  ₹{chosenProducts.length > 0 && includeHamperWrap ? 49 : 0}
                </span>
              </div>
              <div className="flex justify-between text-base font-extrabold text-navy-900">
                <span>Estimated Total:</span>
                <span>₹{hamperTotal}</span>
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-navy-900 py-3 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
            >
              Add Custom Hamper to Cart →
            </button>
          </section>
        </form>
      )}
      </main>
    </>
  );
}
