'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { StatusBadge } from '@gso/ui';
import { StorefrontNavbar } from '../../../components/StorefrontNavbar';
import { customerApiFetch } from '../../../lib/api';
import { useCartStore } from '../../../stores/cart-store';
import { useCustomerAuthStore } from '../../../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

interface ProductDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isCustomizable: boolean;
  category: { name: string };
  images: Array<{ url: string }>;
  variants: Array<{
    id: string;
    variantName: string;
    sellingPrice: string;
    discountPrice: string | null;
    mrp: string;
    availableQty: number;
  }>;
}

export default function ProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const accessToken = useCustomerAuthStore((s) => s.accessToken);

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [giftMessage, setGiftMessage] = useState('');
  const [customNameText, setCustomNameText] = useState('');
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');
  const [giftWrapRequired, setGiftWrapRequired] = useState(false);
  const [inWishlist, setInWishlist] = useState(false);
  const [savingWishlist, setSavingWishlist] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/storefront/products/${params.slug}`)
      .then((r) => r.json())
      .then((j: { success: boolean; data?: { product: ProductDetail } }) => {
        if (j.success && j.data) {
          setProduct(j.data.product);
          if (j.data.product.variants[0]) {
            setSelectedVariantId(j.data.product.variants[0].id);
          }
        }
      })
      .catch(() => undefined);
  }, [params.slug]);

  const variant = product?.variants.find((v) => v.id === selectedVariantId) ?? product?.variants[0];

  function handleAddToCart() {
    if (!product || !variant) return;
    if (variant.availableQty <= 0) {
      setFeedback('This variant is currently out of stock.');
      return;
    }
    if (quantity > variant.availableQty) {
      setFeedback(`Only ${variant.availableQty} unit(s) available right now.`);
      setQuantity(variant.availableQty);
      return;
    }
    addItem({
      variantId: variant.id,
      productName: product.name,
      variantName: variant.variantName,
      unitPrice: Number(variant.discountPrice ?? variant.sellingPrice),
      quantity,
      giftMessage: giftMessage.trim() || undefined,
      customNameText: customNameText.trim() || undefined,
      customPhotoUrl: customPhotoUrl.trim() || undefined,
      giftWrapRequired,
    });
    router.push('/cart');
  }

  async function handleWishlist() {
    if (!variant) return;
    setFeedback(null);
    if (!accessToken) {
      router.push(`/login?next=${encodeURIComponent(`/product/${params.slug}`)}`);
      return;
    }
    setSavingWishlist(true);
    try {
      const json = await customerApiFetch<{ added: boolean }>(
        `/storefront/wishlist/${variant.id}`,
        { method: 'POST' },
      );
      if (json.sessionExpired) {
        router.push(`/login?next=${encodeURIComponent(`/product/${params.slug}`)}`);
        return;
      }
      if (!json.success || !json.data) {
        setFeedback(json.error?.message ?? 'Could not update wishlist.');
        return;
      }
      setInWishlist(json.data.added);
      setFeedback(json.data.added ? 'Saved to your wishlist!' : 'Removed from wishlist.');
    } catch {
      setFeedback('Unable to reach wishlist service.');
    } finally {
      setSavingWishlist(false);
    }
  }

  if (!product || !variant) {
    return (
      <>
        <StorefrontNavbar subtitle="Loading Product" />
        <main className="mx-auto max-w-4xl px-4 py-10 text-sm text-slate-500">
          Loading gift details...
        </main>
      </>
    );
  }

  const activePrice = variant.discountPrice ?? variant.sellingPrice;

  return (
    <>
      <StorefrontNavbar subtitle={product.category.name} />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="mb-4">
          <Link
            href="/shop"
            className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline"
          >
            ← Back to Shop
          </Link>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
        <div className="flex h-80 items-center justify-center rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          {product.images[0]?.url ? (
            <img src={product.images[0].url} alt={product.name} className="h-full w-full rounded-xl object-cover" />
          ) : (
            <span className="text-sm text-slate-400">Product Image</span>
          )}
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{product.name}</h1>
            {product.isCustomizable ? <StatusBadge label="Personalised" tone="brand" /> : null}
          </div>
          <p className="text-sm text-slate-600">{product.description}</p>
          <div className="flex items-baseline gap-3">
            <span className="text-2xl font-bold text-navy-900">₹{activePrice}</span>
            <span className="text-sm text-slate-400 line-through">₹{variant.mrp}</span>
            <StatusBadge
              label={
                variant.availableQty > 0
                  ? `In Stock (${variant.availableQty} left)`
                  : 'Out of Stock'
              }
              tone={variant.availableQty > 0 ? 'success' : 'danger'}
            />
          </div>

          {product.variants.length > 1 ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Option</label>
              <select
                value={variant.id}
                onChange={(e) => setSelectedVariantId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {product.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.variantName} — ₹{v.discountPrice ?? v.sellingPrice}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Gift Personalisation &amp; Wrapping
            </h2>
            <textarea
              rows={2}
              placeholder="Personalised gift message card (Optional)"
              value={giftMessage}
              onChange={(e) => setGiftMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {product.isCustomizable ? (
              <>
                <input
                  type="text"
                  placeholder="Custom name printing (Optional)"
                  value={customNameText}
                  onChange={(e) => setCustomNameText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="url"
                  placeholder="Custom photo URL (Optional)"
                  value={customPhotoUrl}
                  onChange={(e) => setCustomPhotoUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </>
            ) : null}
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={giftWrapRequired}
                onChange={(e) => setGiftWrapRequired(e.target.checked)}
              />
              Add Premium Gift Wrapping (+₹49)
            </label>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="number"
              min={1}
              max={Math.max(1, Math.min(20, variant.availableQty || 1))}
              disabled={variant.availableQty <= 0}
              value={quantity}
              onChange={(e) => {
                const maxAllowed = Math.max(1, Math.min(20, variant.availableQty || 1));
                setQuantity(Math.min(maxAllowed, Math.max(1, Number(e.target.value) || 1)));
              }}
              className="w-20 rounded-lg border border-slate-300 px-3 py-2.5 text-sm disabled:bg-slate-100"
            />
            <button
              type="button"
              disabled={variant.availableQty <= 0}
              onClick={handleAddToCart}
              className="flex-1 rounded-xl bg-navy-900 px-6 py-3 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:ring-0"
            >
              {variant.availableQty > 0 ? 'Add to Cart' : 'Out of Stock'}
            </button>
            <button
              type="button"
              disabled={savingWishlist}
              onClick={() => void handleWishlist()}
              className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                inWishlist
                  ? 'border-gold-500 bg-gold-50 text-navy-900'
                  : 'border-gold-500/50 bg-white text-navy-900 hover:bg-gold-50'
              }`}
            >
              {savingWishlist ? 'Saving...' : inWishlist ? '♥ Saved' : '♥ Wishlist'}
            </button>
          </div>
          {feedback ? (
            <p className="text-xs font-semibold text-gold-700">
              {feedback}{' '}
              {inWishlist ? (
                <Link href="/wishlist" className="text-navy-900 underline">
                  View Wishlist →
                </Link>
              ) : null}
            </p>
          ) : null}
        </div>
      </div>
    </main>
    </>
  );
}
