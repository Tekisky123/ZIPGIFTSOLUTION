'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BrandLogo } from '@gso/ui';
import { useCartStore } from '../stores/cart-store';
import { useCustomerAuthStore } from '../stores/customer-auth-store';

interface StorefrontNavbarProps {
  subtitle?: string;
}

export function StorefrontNavbar({ subtitle = 'Nanded Gift Studio' }: StorefrontNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useCustomerAuthStore((s) => s.user);
  const authHydrated = useCustomerAuthStore((s) => s.hasHydrated);
  const cartCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const cartHydrated = useCartStore((s) => s.hasHydrated);
  const [query, setQuery] = useState('');

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/shop?search=${encodeURIComponent(trimmed)}` : '/shop');
  }

  const navLinkClass = (href: string) =>
    `rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
      pathname === href
        ? 'bg-gold-500/20 text-gold-400 ring-1 ring-gold-400/40'
        : 'text-slate-100 hover:bg-white/10 hover:text-gold-400'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-gold-500/40 bg-navy-900 text-white shadow-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="shrink-0">
          <BrandLogo variant="dark" subtitle={subtitle} />
        </Link>

        {/* Instant Search Bar */}
        <form
          onSubmit={handleSearch}
          className="order-3 flex w-full items-center overflow-hidden rounded-full bg-white p-0.5 ring-1 ring-gold-400/60 focus-within:ring-2 focus-within:ring-gold-400 md:order-2 md:max-w-sm md:flex-1"
        >
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search gifts, hampers, resin, balloons..."
            aria-label="Search products"
            className="w-full bg-transparent px-4 py-2 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-full bg-gold-500 px-4 py-2 text-xs font-bold text-navy-950 transition hover:bg-gold-400"
          >
            Search
          </button>
        </form>

        {/* Navigation Links */}
        <nav className="order-2 flex flex-wrap items-center gap-1.5 md:order-3">
          <Link href="/shop" className={navLinkClass('/shop')}>
            Shop
          </Link>
          <Link href="/custom-hamper" className={navLinkClass('/custom-hamper')}>
            Hampers
          </Link>
          <Link href="/party-setup" className={navLinkClass('/party-setup')}>
            Event Setup
          </Link>
          <Link
            href="/orders"
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
              pathname === '/orders' || pathname === '/track'
                ? 'bg-gold-500/20 text-gold-400 ring-1 ring-gold-400/40'
                : 'text-slate-100 hover:bg-white/10 hover:text-gold-400'
            }`}
          >
            My Orders
          </Link>
          <Link
            href="/wishlist"
            title="Wishlist"
            aria-label="Wishlist"
            className={`rounded-lg px-2.5 py-1.5 text-base font-bold transition ${
              pathname === '/wishlist'
                ? 'bg-gold-500/20 text-gold-400 ring-1 ring-gold-400/40'
                : 'text-gold-400 hover:bg-white/10'
            }`}
          >
            ♥
          </Link>
          <Link
            href="/cart"
            className="rounded-full border border-gold-400/60 bg-navy-950 px-3.5 py-1.5 text-sm font-bold text-gold-400 transition hover:bg-gold-500 hover:text-navy-950"
          >
            {cartHydrated ? `Cart (${cartCount})` : 'Cart'}
          </Link>
          {!authHydrated ? (
            <span className="inline-block h-8 w-20 animate-pulse rounded-full bg-gold-500/40" />
          ) : user ? (
            <Link
              href="/account"
              className="rounded-full bg-gold-500 px-3.5 py-1.5 text-sm font-bold text-navy-950 transition hover:bg-gold-400"
            >
              {user.fullName.split(' ')[0]}
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-full bg-gold-500 px-4 py-1.5 text-sm font-bold text-navy-950 transition hover:bg-gold-400"
            >
              Sign In
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
