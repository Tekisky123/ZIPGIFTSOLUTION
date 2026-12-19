'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { StorefrontNavbar } from '../../components/StorefrontNavbar';
import { customerApiFetch } from '../../lib/api';
import { useCartStore } from '../../stores/cart-store';
import { useCustomerAuthStore } from '../../stores/customer-auth-store';

interface WishlistEntry {
  id: string;
  variant: {
    id: string;
    variantName: string;
    sellingPrice: string;
    discountPrice: string | null;
    product: {
      name: string;
      slug: string;
      images?: Array<{ url: string }>;
    };
  };
}

export default function WishlistPage() {
  const router = useRouter();
  const { accessToken, user } = useCustomerAuthStore();
  const addItem = useCartStore((s) => s.addItem);
  const [items, setItems] = useState<WishlistEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadWishlist() {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const j = await customerApiFetch<WishlistEntry[]>('/storefront/wishlist');
      if (j.sessionExpired) {
        router.push('/login?next=%2Fwishlist');
        return;
      }
      if (!j.success) {
        setError(j.error?.message ?? 'Unable to load wishlist.');
        return;
      }
      setItems(j.data ?? []);
    } catch {
      setError('Unable to reach wishlist service.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadWishlist();
  }, [accessToken]);

  async function handleRemove(variantId: string) {
    setError(null);
    const j = await customerApiFetch<{ added: boolean }>(`/storefront/wishlist/${variantId}`, {
      method: 'POST',
    });
    if (j.sessionExpired) {
      router.push('/login?next=%2Fwishlist');
      return;
    }
    if (!j.success) {
      setError(j.error?.message ?? 'Could not remove item.');
      return;
    }
    setItems((prev) => prev.filter((item) => item.variant.id !== variantId));
  }

  function handleMoveToCart(entry: WishlistEntry) {
    addItem({
      variantId: entry.variant.id,
      productName: entry.variant.product.name,
      variantName: entry.variant.variantName,
      unitPrice: Number(entry.variant.discountPrice ?? entry.variant.sellingPrice),
      quantity: 1,
      giftWrapRequired: false,
    });
    router.push('/cart');
  }

  return (
    <>
      <StorefrontNavbar subtitle="My Wishlist" />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gold-500/30 pb-4">
          <h1 className="text-2xl font-bold text-navy-900">Saved Wishlist ({items.length})</h1>
          <Link href="/shop" className="text-sm font-semibold text-navy-900 hover:text-gold-600 hover:underline">
            ← Continue Shopping
          </Link>
        </div>

        {error ? (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        ) : null}

        {!user || !accessToken ? (
          <div className="mt-8 rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
            <h2 className="text-lg font-bold text-navy-900">Sign In to View Your Wishlist</h2>
            <p className="mt-2 text-sm text-slate-600">
              Save your favorite gift items while browsing and access them anytime across devices.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link
                href="/login?next=%2Fwishlist"
                className="rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-bold text-gold-400 hover:bg-navy-800"
              >
                Sign In to Wishlist
              </Link>
              <Link
                href="/register?next=%2Fwishlist"
                className="rounded-xl border border-navy-900 bg-white px-5 py-2.5 text-sm font-bold text-navy-900 hover:bg-slate-50"
              >
                Register
              </Link>
            </div>
          </div>
        ) : loading ? (
          <div className="mt-8 rounded-2xl bg-white p-8 text-center text-sm text-slate-500 ring-1 ring-slate-200">
            Loading your saved wishlist...
          </div>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-2xl bg-white p-10 text-center shadow-sm ring-1 ring-slate-200">
            <h2 className="text-lg font-bold text-navy-900">Your wishlist is empty</h2>
            <p className="mt-1 text-sm text-slate-600">
              Tap the <strong>♥ Wishlist</strong> button on any gift product page to save it here.
            </p>
            <Link
              href="/shop"
              className="mt-5 inline-block rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-bold text-gold-400 hover:bg-navy-800"
            >
              Browse Gift Catalog →
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((w) => {
              const price = w.variant.discountPrice ?? w.variant.sellingPrice;
              const imgUrl = w.variant.product.images?.[0]?.url;
              return (
                <div
                  key={w.id}
                  className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100"
                >
                  <div>
                    <Link
                      href={`/product/${w.variant.product.slug}`}
                      className="flex h-40 items-center justify-center overflow-hidden rounded-xl bg-navy-50 text-xs text-navy-700"
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={w.variant.product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="font-semibold">View Gift</span>
                      )}
                    </Link>
                    <Link
                      href={`/product/${w.variant.product.slug}`}
                      className="mt-3 block text-base font-bold text-navy-900 hover:text-gold-600"
                    >
                      {w.variant.product.name}
                    </Link>
                    <div className="mt-0.5 text-xs text-slate-500">{w.variant.variantName}</div>
                    <div className="mt-2 text-lg font-extrabold text-navy-900">₹{price}</div>
                  </div>
                  <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => handleMoveToCart(w)}
                      className="flex-1 rounded-lg bg-navy-900 px-3 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800"
                    >
                      Add to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemove(w.variant.id)}
                      className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
