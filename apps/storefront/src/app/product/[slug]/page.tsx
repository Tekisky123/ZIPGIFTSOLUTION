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

interface ProductReviewRow {
  id: string;
  rating: number;
  title?: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  authorName: string;
  createdAt: string;
}

interface RecommendedProduct {
  id: string;
  name: string;
  slug: string;
  images: Array<{ url: string }>;
  variants: Array<{
    id: string;
    sellingPrice: string;
    discountPrice: string | null;
    mrp: string;
  }>;
}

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

const GIFT_NOTE_TEMPLATES = [
  { label: 'Birthday', text: 'Wishing you a joyful birthday filled with smiles & unforgettable surprises!' },
  { label: 'Anniversary', text: 'Happy Anniversary! Here is to many more years of love, laughter & memories together.' },
  { label: 'Romantic', text: 'A little keepsake to remind you how special you are to me every single day.' },
  { label: 'Thank You', text: 'Thank you from the heart for everything — hope this brings a bright smile!' },
] as const;

export default function ProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const accessToken = useCustomerAuthStore((s) => s.accessToken);

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [recommendations, setRecommendations] = useState<RecommendedProduct[]>([]);
  const [reviews, setReviews] = useState<ProductReviewRow[]>([]);
  const [reviewSummary, setReviewSummary] = useState({ averageRating: 0, reviewCount: 0 });
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [giftMessage, setGiftMessage] = useState('');
  const [customNameText, setCustomNameText] = useState('');
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');
  const [giftWrapRequired, setGiftWrapRequired] = useState(false);
  const [inWishlist, setInWishlist] = useState(false);
  const [savingWishlist, setSavingWishlist] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [addedToCart, setAddedToCart] = useState(false);

  const [showReviewBox, setShowReviewBox] = useState(false);
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revError, setRevError] = useState<string | null>(null);

  useEffect(() => {
    setActiveImageIndex(0);
    fetch(`${API_BASE}/storefront/products/${params.slug}`)
      .then((r) => r.json())
      .then(
        (j: {
          success: boolean;
          data?: {
            product: ProductDetail;
            recommendations?: RecommendedProduct[];
            reviews?: ProductReviewRow[];
            reviewSummary?: { averageRating: number; reviewCount: number };
          };
        }) => {
          if (j.success && j.data) {
            setProduct(j.data.product);
            setRecommendations(j.data.recommendations ?? []);
            setReviews(j.data.reviews ?? []);
            if (j.data.reviewSummary) setReviewSummary(j.data.reviewSummary);
            if (j.data.product.variants[0]) {
              setSelectedVariantId(j.data.product.variants[0].id);
            }
          }
        },
      )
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
    setAddedToCart(true);
    setFeedback(`Added ${quantity} × ${product.name} to your cart.`);
    setTimeout(() => setAddedToCart(false), 2500);
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setRevError(null);
    if (!accessToken) {
      router.push(`/login?next=${encodeURIComponent(`/product/${params.slug}`)}`);
      return;
    }
    if (revComment.trim().length < 3) {
      setRevError('Please write at least a short review.');
      return;
    }
    setRevSubmitting(true);
    try {
      const res = await customerApiFetch('/storefront/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          rating: revRating,
          title: revTitle.trim() || undefined,
          comment: revComment.trim(),
        }),
      });
      if (!res.success) {
        setRevError(res.error?.message ?? 'Could not submit review.');
        return;
      }
      setShowReviewBox(false);
      setRevTitle('');
      setRevComment('');
      const refreshed = await fetch(`${API_BASE}/storefront/products/${params.slug}`).then((r) =>
        r.json(),
      );
      if (refreshed.success && refreshed.data) {
        setReviews(refreshed.data.reviews ?? []);
        if (refreshed.data.reviewSummary) setReviewSummary(refreshed.data.reviewSummary);
      }
    } catch {
      setRevError('Unable to reach reviews service.');
    } finally {
      setRevSubmitting(false);
    }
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
        <div className="space-y-3">
          <div className="flex h-80 items-center justify-center rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            {product.images[activeImageIndex]?.url || product.images[0]?.url ? (
              <img
                src={product.images[activeImageIndex]?.url ?? product.images[0]!.url}
                alt={product.name}
                className="h-full w-full rounded-xl object-cover"
              />
            ) : (
              <span className="text-sm text-slate-400">Product Image</span>
            )}
          </div>
          {product.images.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {product.images.map((img, idx) => (
                <button
                  key={`${img.url}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  className={`h-14 w-14 overflow-hidden rounded-lg border transition ${
                    activeImageIndex === idx
                      ? 'border-gold-500 ring-2 ring-gold-400'
                      : 'border-slate-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={img.url} alt={`${product.name} ${idx + 1}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{product.name}</h1>
            {product.isCustomizable ? <StatusBadge label="Personalised" tone="brand" /> : null}
            {reviewSummary.reviewCount > 0 ? (
              <span className="rounded-full bg-gold-100 px-2.5 py-0.5 text-xs font-bold text-navy-900">
                ★ {reviewSummary.averageRating} ({reviewSummary.reviewCount})
              </span>
            ) : null}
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
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Quick Note Ideas:</span>
              {GIFT_NOTE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => setGiftMessage(tpl.text)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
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
              className={`flex-1 rounded-xl px-6 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:ring-0 ${
                addedToCart
                  ? 'bg-emerald-700 text-white'
                  : 'bg-navy-900 text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800'
              }`}
            >
              {variant.availableQty > 0
                ? addedToCart
                  ? 'Added to Cart ✓'
                  : 'Add to Cart'
                : 'Out of Stock'}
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold-400/50 bg-gold-50/70 px-3.5 py-2 text-xs font-semibold text-navy-900">
              <span>{feedback}</span>
              <div className="flex items-center gap-3">
                {inWishlist ? (
                  <Link href="/wishlist" className="text-navy-900 underline">
                    View Wishlist →
                  </Link>
                ) : null}
                <Link
                  href="/cart"
                  className="rounded-lg bg-navy-900 px-3 py-1 text-[11px] font-bold text-gold-400 hover:bg-navy-800"
                >
                  View Cart →
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section className="mt-10 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-navy-900">
              Customer Reviews{' '}
              {reviewSummary.reviewCount > 0
                ? `· ★ ${reviewSummary.averageRating}/5 (${reviewSummary.reviewCount})`
                : ''}
            </h2>
            <p className="text-xs text-slate-500">
              {reviewSummary.reviewCount === 0
                ? 'Be the first to share your gifting experience.'
                : 'Verified shopper feedback'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!accessToken) {
                router.push(`/login?next=${encodeURIComponent(`/product/${params.slug}`)}`);
                return;
              }
              setShowReviewBox((v) => !v);
            }}
            className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800"
          >
            {showReviewBox ? 'Close Form' : 'Write a Review'}
          </button>
        </div>

        {showReviewBox ? (
          <form onSubmit={handleSubmitReview} className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-slate-700">Your Rating:</span>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRevRating(star)}
                  className={`text-xl leading-none ${
                    star <= revRating ? 'text-gold-500' : 'text-slate-300'
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
            <input
              type="text"
              placeholder="Headline (Optional)"
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              required
              placeholder="Write about gift quality, wrapping & delivery..."
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            {revError ? <p className="text-xs font-semibold text-rose-700">{revError}</p> : null}
            <button
              type="submit"
              disabled={revSubmitting}
              className="rounded-lg bg-gold-500 px-4 py-2 text-xs font-extrabold text-navy-950 hover:bg-gold-400 disabled:opacity-60"
            >
              {revSubmitting ? 'Posting...' : 'Post Review'}
            </button>
          </form>
        ) : null}

        {reviews.length > 0 ? (
          <div className="mt-4 divide-y divide-slate-100">
            {reviews.map((r) => (
              <div key={r.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-navy-900">{r.authorName}</span>
                    {r.isVerifiedPurchase ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Verified Purchase ✓
                      </span>
                    ) : null}
                  </div>
                  <span className="text-xs font-extrabold text-gold-600">★ {r.rating}/5</span>
                </div>
                {r.title ? <div className="mt-1 text-xs font-bold text-navy-900">{r.title}</div> : null}
                <p className="mt-1 text-xs text-slate-600">{r.comment}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Similar Gifts Recommendations */}
      {recommendations.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-bold text-navy-900">Similar Gifts You May Like</h2>
          <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            {recommendations.map((rec) => {
              const rv = rec.variants?.[0];
              if (!rv) return null;
              return (
                <Link
                  key={rec.id}
                  href={`/product/${rec.slug}`}
                  className="group rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-navy-100 transition hover:ring-gold-500"
                >
                  <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl bg-navy-50">
                    {rec.images?.[0]?.url ? (
                      <img
                        src={rec.images[0].url}
                        alt={rec.name}
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">Gift Image</span>
                    )}
                  </div>
                  <div className="mt-2.5 line-clamp-2 text-xs font-bold text-navy-900 group-hover:text-gold-600">
                    {rec.name}
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-navy-900">
                    ₹{rv.discountPrice ?? rv.sellingPrice}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </main>
    </>
  );
}
