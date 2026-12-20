'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { INITIAL_GIFT_CATEGORIES } from '@gso/shared';
import { StatusBadge } from '@gso/ui';
import { CategoryArtworkHeader } from '../components/CategoryArtworkHeader';
import { StorefrontNavbar } from '../components/StorefrontNavbar';
import { WebAiGiftStudio } from '../components/WebAiGiftStudio';
import { useCustomerAuthStore } from '../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

interface StorefrontCategory {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  parentId?: string | null;
  description?: string | null;
}

const CATEGORY_IMAGES: Record<string, string> = {
  'wedding-culture-traditions': '/images/categories/wedding-culture-traditions.jpg',
  'mr-doctor-gifting': '/images/categories/mr-doctor-gifting.jpg',
  'teddy-bears': '/images/categories/teddy-bears.jpg',
  watches: '/images/categories/watches.jpg',
  'crockery-kitchenware': '/images/categories/crockery-kitchenware.jpg',
  'decorative-items': '/images/categories/decorative-items.jpg',
  'artificial-plants-planters': '/images/categories/artificial-plants-planters.jpg',
  'home-decor': '/images/categories/home-decor.jpg',
  'stationery-school-supplies': '/images/categories/stationery-school-supplies.jpg',
};

const FOCUSED_DEPARTMENT_BADGE: Record<string, string> = {
  'wedding-culture-traditions': 'Traditions & Emotions',
  'bulk-orders-corporate-gifting': 'Bulk & Corporate',
  'mr-doctor-gifting': 'MR & Doctor Special',
};

interface FeaturedProduct {
  id: string;
  name: string;
  slug: string;
  isCustomizable: boolean;
  category: { id: string; name: string };
  images: Array<{ url: string }>;
  variants: Array<{
    id: string;
    variantName: string;
    sellingPrice: string;
    discountPrice: string | null;
    mrp: string;
    inventoryBalances?: Array<{ availableQty: string | number }>;
  }>;
}

const SALE_OFFERS = [
  {
    tag: 'FLASH SALE',
    headline: 'Up to 25% OFF on Luxury Gift Hampers, Engraved Keepsakes & Perfumes',
    ctaLabel: 'Grab Deals',
    ctaHref: '/shop',
  },
  {
    tag: 'COMBO OFFER',
    headline: 'Flat ₹49 Gift Wrapping + Personalised Greeting Card When You Combine Gifts',
    ctaLabel: 'Build Hamper',
    ctaHref: '/custom-hamper',
  },
  {
    tag: 'FREE DELIVERY',
    headline: '1-Day Express Dispatch in Nanded & Free Delivery on Orders Above ₹999',
    ctaLabel: 'Shop Gifts',
    ctaHref: '/shop',
  },
  {
    tag: 'PARTY SPECIAL',
    headline: '3–4 Hr Event & Birthday Balloon Venue Setup by Our Team Starting ~₹499',
    ctaLabel: 'Book Setup',
    ctaHref: '/party-setup',
  },
] as const;

const OFFER_SLIDES = [
  {
    fullCover: true,
    badge: 'Mega Gift Sale · Up to 25% Off',
    thumbLabel: 'Mega Sale · 25% Off',
    title: 'Festive & Surprise Gift Sale — Save Big on Hampers & Keepsakes',
    subtitle:
      'Limited-time markdowns across luxury gift hampers, crystal keepsakes, watches, perfumes, and personalised combos — delivered in 1 day.',
    highlight: 'Up to 25% Instant Savings · Extra Hamper Wrapping Perks',
    ctaLabel: 'Grab Sale Deals',
    ctaHref: '/shop',
    secondaryLabel: 'Build Custom Hamper',
    secondaryHref: '/custom-hamper',
    image: '/images/mega-sale-banner.jpg',
    imageAlt: 'Full-cover festive sale banner with luxury navy and gold gift hampers, fairy lights, and balloons',
    accent: 'from-[#091830] via-navy-950 to-[#112444]',
  },
  {
    fullCover: false,
    badge: '1-Day Express Delivery · Nanded',
    thumbLabel: 'Custom Hampers & Resin',
    title: 'Custom Gift Hampers, Resin Art & Handmade Gifts',
    subtitle:
      'Build your own hamper combo with a personalised greeting card, custom name resin art, or handmade keepsakes — pre-book today and get guaranteed 1-day delivery.',
    highlight: 'Flat ₹49 Luxury Hamper Wrapping · Combine Multiple Products',
    ctaLabel: 'Build Custom Hamper',
    ctaHref: '/custom-hamper',
    secondaryLabel: 'Shop All Gifts',
    secondaryHref: '/shop',
    image: '/images/custom-hamper-card.jpg',
    imageAlt: 'Luxury custom navy and gold gift hamper with resin art and greeting card',
    accent: 'from-navy-950 via-navy-900 to-[#163158]',
  },
  {
    fullCover: false,
    badge: '3–4 Hours Express Setup · Nanded',
    thumbLabel: '3–4 Hr Event Setup',
    title: 'Birthday Party & Small Event Decoration at Your Venue',
    subtitle:
      'Order party decoration items & schedule our delivery boy 3–4 hours before your event — we bring, inflate, install balloons & set up your entire venue.',
    highlight: 'Setup Charges Vary by Event Size · Same-Day Venue Slots Open',
    ctaLabel: 'Book Event Setup',
    ctaHref: '/party-setup',
    secondaryLabel: 'Browse Party Decor',
    secondaryHref: '/shop?search=Balloon',
    image: '/images/party-decor-setup.jpg',
    imageAlt: 'Birthday party navy and gold balloon arch with curtain backdrop and fairy lights',
    accent: 'from-[#0F2442] via-navy-900 to-[#1C3A63]',
  },
  {
    fullCover: false,
    badge: 'Surprise Gift Specialists',
    thumbLabel: 'Surprise Gifts',
    title: 'Make Someone Smile — Surprise Gifts Delivered Right on Time',
    subtitle:
      'Curated surprises for Girlfriend, Boyfriend, Wife, Husband, Kids & Best Friends with custom notes, scheduled delivery dates, and live WhatsApp & SMS tracking.',
    highlight: 'Instant WhatsApp & SMS Order Tracking Included on Every Order',
    ctaLabel: 'Explore Occasions',
    ctaHref: '#occasion-collections',
    secondaryLabel: 'Shop Surprise Gifts',
    secondaryHref: '/shop',
    image: '/images/surprise-gifts-slide.jpg',
    imageAlt: 'Luxury navy and gold surprise gift boxes with teddy bear, watch, and perfume',
    accent: 'from-navy-900 via-[#122B4E] to-navy-950',
  },
] as const;

export default function StorefrontHomePage() {
  const user = useCustomerAuthStore((s) => s.user);
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeSale, setActiveSale] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [isSalePaused, setIsSalePaused] = useState(false);
  const [categories, setCategories] = useState<StorefrontCategory[]>([]);
  const [products, setProducts] = useState<FeaturedProduct[]>([]);

  useEffect(() => {
    if (isHeroPaused) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % OFFER_SLIDES.length);
    }, 7500);
    return () => clearInterval(timer);
  }, [isHeroPaused, activeSlide]);

  useEffect(() => {
    if (isSalePaused) return;
    const saleTimer = setInterval(() => {
      setActiveSale((prev) => (prev + 1) % SALE_OFFERS.length);
    }, 6000);
    return () => clearInterval(saleTimer);
  }, [isSalePaused, activeSale]);

  useEffect(() => {
    fetch(`${API_BASE}/catalog/categories`)
      .then((r) => r.json())
      .then((j: { success: boolean; data?: StorefrontCategory[] }) => {
        if (j.success && j.data) setCategories(j.data);
      })
      .catch(() => undefined);

    fetch(`${API_BASE}/catalog/products?status=ACTIVE&limit=12`)
      .then((r) => r.json())
      .then((j: { success: boolean; data?: FeaturedProduct[] }) => {
        if (j.success && j.data) setProducts(j.data);
      })
      .catch(() => undefined);
  }, []);

  const stockedProducts = products.filter((p) => {
    const v = p.variants[0];
    if (!v) return false;
    const avail = v.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0;
    return avail > 0;
  });

  const mainCategories = categories
    .filter(
      (c) => !c.parentId && c.description !== 'Occasion-Based Collection' && c.slug !== 'test',
    )
    .sort((a, b) => {
      const aFocused = a.slug in FOCUSED_DEPARTMENT_BADGE ? 1 : 0;
      const bFocused = b.slug in FOCUSED_DEPARTMENT_BADGE ? 1 : 0;
      return bFocused - aFocused;
    });
  const occasionCollections = categories.filter(
    (c) => !c.parentId && c.description === 'Occasion-Based Collection',
  );
  const subcategoriesByParent = new Map<string, StorefrontCategory[]>();
  for (const c of categories) {
    if (c.parentId) {
      const list = subcategoriesByParent.get(c.parentId) ?? [];
      list.push(c);
      subcategoriesByParent.set(c.parentId, list);
    }
  }

  const slide = OFFER_SLIDES[activeSlide]!;
  const sale = SALE_OFFERS[activeSale]!;

  return (
    <>
      <StorefrontNavbar subtitle="Nanded Flagship · 1-Day Delivery" />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* Eye-Catching Offers Carousel */}
      <section
        onMouseEnter={() => setIsHeroPaused(true)}
        onMouseLeave={() => setIsHeroPaused(false)}
        className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${slide.accent} p-6 text-white shadow-xl ring-1 ring-gold-500/40 transition-colors duration-700 sm:p-9`}
      >
        {slide.fullCover && (
          <>
            <img
              src={slide.image}
              alt={slide.imageAlt}
              className="absolute inset-0 h-full w-full object-cover object-right"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-950/80 to-navy-950/20" />
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-navy-950/90 to-transparent" />
          </>
        )}

        <div className="relative z-10 grid min-h-[290px] items-center gap-7 lg:grid-cols-12">
          <div className={slide.fullCover ? 'lg:col-span-6' : 'lg:col-span-7'}>
            <span className="inline-flex items-center rounded-full bg-gold-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-gold-400 ring-1 ring-gold-400/50">
              {slide.badge}
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {slide.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-200 sm:text-base">
              {slide.subtitle}
            </p>
            <div className="mt-4 inline-block rounded-lg border border-gold-400/30 bg-white/10 px-3 py-1.5 text-xs font-semibold text-gold-100 backdrop-blur-sm">
              ★ {slide.highlight}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={slide.ctaHref}
                className="rounded-xl bg-gold-500 px-6 py-3 text-sm font-bold text-navy-950 shadow-lg transition hover:bg-gold-400"
              >
                {slide.ctaLabel} →
              </Link>
              <Link
                href={slide.secondaryHref}
                className="rounded-xl border border-gold-400/50 bg-navy-950/50 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                {slide.secondaryLabel}
              </Link>
            </div>
          </div>

          {!slide.fullCover && (
            <Link
              href={slide.ctaHref}
              className="group relative block h-64 overflow-hidden rounded-2xl border border-gold-400/50 bg-navy-950 shadow-2xl sm:h-72 lg:col-span-5"
            >
              <img
                key={slide.image}
                src={slide.image}
                alt={slide.imageAlt}
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950/90 via-navy-950/40 to-transparent p-4">
                <span className="text-xs font-bold text-gold-400">{slide.ctaLabel} →</span>
              </div>
            </Link>
          )}
        </div>

        {/* Interactive Thumbnail Tabs + Prev/Next */}
        <div className="relative z-10 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {OFFER_SLIDES.map((s, idx) => (
              <button
                key={s.badge}
                type="button"
                aria-label={`Show offer ${idx + 1}: ${s.thumbLabel}`}
                onClick={() => setActiveSlide(idx)}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                  activeSlide === idx
                    ? 'border-gold-400 bg-gold-500 text-navy-950 shadow'
                    : 'border-white/20 bg-white/10 text-slate-100 hover:bg-white/20'
                }`}
              >
                <img
                  src={s.image}
                  alt={s.thumbLabel}
                  className="h-7 w-7 rounded-md object-cover ring-1 ring-white/30"
                />
                <span>{s.thumbLabel}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setActiveSlide((prev) => (prev - 1 + OFFER_SLIDES.length) % OFFER_SLIDES.length)
              }
              className="rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
            >
              ← Prev
            </button>
            <button
              type="button"
              onClick={() => setActiveSlide((prev) => (prev + 1) % OFFER_SLIDES.length)}
              className="rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
            >
              Next →
            </button>
          </div>
        </div>
      </section>

      {/* Auto-Rotating Sale Offer Slider */}
      <div
        onMouseEnter={() => setIsSalePaused(true)}
        onMouseLeave={() => setIsSalePaused(false)}
        className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-navy-950 px-4 py-2.5 text-white shadow-sm ring-1 ring-gold-500/50"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="shrink-0 rounded-full bg-gold-500 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-navy-950">
            {sale.tag}
          </span>
          <p className="truncate text-xs font-semibold text-gold-100 sm:text-sm">
            {sale.headline}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-1 sm:flex">
            {SALE_OFFERS.map((item, idx) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => setActiveSale(idx)}
                aria-label={`View sale offer ${idx + 1}: ${item.tag}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === activeSale ? 'w-5 bg-gold-400' : 'w-1.5 bg-white/30 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setActiveSale((prev) => (prev - 1 + SALE_OFFERS.length) % SALE_OFFERS.length)}
            aria-label="Previous sale offer"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white transition hover:bg-white/20"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => setActiveSale((prev) => (prev + 1) % SALE_OFFERS.length)}
            aria-label="Next sale offer"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white transition hover:bg-white/20"
          >
            ›
          </button>
          <Link
            href={sale.ctaHref}
            className="rounded-lg bg-gold-500 px-3 py-1 text-xs font-bold text-navy-950 transition hover:bg-gold-400"
          >
            {sale.ctaLabel} →
          </Link>
        </div>
      </div>

      {/* Instant Decision Trust Bar */}
      <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link
          href="/shop"
          className="group rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 transition hover:-translate-y-0.5 hover:ring-gold-500"
        >
          <div className="text-xs font-bold uppercase tracking-wide text-gold-600">Fast Delivery</div>
          <div className="mt-1 text-sm font-bold text-navy-900 group-hover:text-gold-600">
            1-Day Gift &amp; Hamper Dispatch
          </div>
          <p className="mt-0.5 text-xs text-slate-600">Quick Nanded local + pan-India shipping.</p>
          <span className="mt-2 inline-block text-[11px] font-bold text-gold-600">Shop Now →</span>
        </Link>
        <Link
          href="/custom-hamper"
          className="group rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 transition hover:-translate-y-0.5 hover:ring-gold-500"
        >
          <div className="text-xs font-bold uppercase tracking-wide text-gold-600">Bespoke Studio</div>
          <div className="mt-1 text-sm font-bold text-navy-900 group-hover:text-gold-600">
            Resin Art &amp; Handmade Combos
          </div>
          <p className="mt-0.5 text-xs text-slate-600">Pre-book custom photo frames, cards &amp; hampers.</p>
          <span className="mt-2 inline-block text-[11px] font-bold text-gold-600">
            Customize Now →
          </span>
        </Link>
        <Link
          href="/party-setup"
          className="group rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 transition hover:-translate-y-0.5 hover:ring-gold-500"
        >
          <div className="text-xs font-bold uppercase tracking-wide text-gold-600">Event Setup</div>
          <div className="mt-1 text-sm font-bold text-navy-900 group-hover:text-gold-600">
            3–4 Hr Venue Decor Service
          </div>
          <p className="mt-0.5 text-xs text-slate-600">Delivery boy visits &amp; sets up balloons &amp; theme.</p>
          <span className="mt-2 inline-block text-[11px] font-bold text-gold-600">Book Setup →</span>
        </Link>
        <Link
          href={user ? '/orders' : '/track'}
          className="group rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 transition hover:-translate-y-0.5 hover:ring-gold-500"
        >
          <div className="text-xs font-bold uppercase tracking-wide text-gold-600">
            {user ? 'My Orders' : 'Live Tracking'}
          </div>
          <div className="mt-1 text-sm font-bold text-navy-900 group-hover:text-gold-600">
            WhatsApp &amp; SMS Order Alerts
          </div>
          <p className="mt-0.5 text-xs text-slate-600">Instant confirmation &amp; delivery notifications.</p>
          <span className="mt-2 inline-block text-[11px] font-bold text-gold-600">
            {user ? 'View My Orders →' : 'Track Order →'}
          </span>
        </Link>
      </section>

      {/* Segregated Special Services: Two Clear Dedicated Experiences */}
      <section className="mt-10 grid gap-6 md:grid-cols-2">
        <div className="flex flex-col justify-between overflow-hidden rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gold-400/60 sm:p-7">
          <div>
            <div className="mb-5 aspect-[4/3] w-full overflow-hidden rounded-2xl bg-gold-50 ring-1 ring-gold-400/40">
              <img
                src="/images/custom-hamper-card.jpg"
                alt="Luxury custom navy and gold gift hamper with handmade resin art and greeting card"
                className="h-full w-full object-cover object-center transition duration-300 hover:scale-105"
              />
            </div>
            <span className="rounded-full bg-gold-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-navy-900">
              Service 1 · 1-Day Delivery
            </span>
            <h2 className="mt-3 text-xl font-extrabold text-navy-900">
              Custom Gift Hampers, Cards &amp; Resin Art
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Create your own personalised gift combo for Wife, Husband, Girlfriend, Boyfriend, or Friends. Mix multiple stocked gifts, add handmade or resin art keepsakes, write a greeting card message, and get 1-day delivery.
            </p>
            <ul className="mt-4 space-y-1.5 text-xs font-medium text-navy-900">
              <li>✓ Combine multiple products from our catalog</li>
              <li>✓ Resin art &amp; handmade gift pre-booking</li>
              <li>✓ Personalised card message + luxury hamper wrapping</li>
            </ul>
          </div>
          <div className="mt-6">
            <Link
              href="/custom-hamper"
              className="inline-block rounded-xl bg-navy-900 px-6 py-3 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
            >
              Open Custom Hamper Builder →
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between overflow-hidden rounded-3xl bg-navy-900 p-6 text-white shadow-sm ring-1 ring-gold-500/40 sm:p-7">
          <div>
            <div className="mb-5 aspect-[4/3] w-full overflow-hidden rounded-2xl bg-navy-950 ring-1 ring-gold-400/40">
              <img
                src="/images/party-decor-setup.jpg"
                alt="Birthday party navy and gold balloon arch with backdrop curtain and fairy lights setup"
                className="h-full w-full object-cover object-center transition duration-300 hover:scale-105"
              />
            </div>
            <span className="rounded-full bg-gold-500/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-gold-400 ring-1 ring-gold-400/40">
              Service 2 · 3–4 Hours Before Event
            </span>
            <h2 className="mt-3 text-xl font-extrabold text-white">
              Birthday Party &amp; Small Event Decoration Setup
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-200">
              Planning a Birthday, Anniversary Surprise, Baby Shower, or Opening Ceremony? Select your decoration combo and book our delivery boy 3–4 hours early — we bring the items and complete full balloon &amp; theme setup at your venue.
            </p>
            <ul className="mt-4 space-y-1.5 text-xs font-medium text-gold-100">
              <li>✓ Delivery boy arrives 3–4 hours prior to event</li>
              <li>✓ Balloons, sashes, light boards &amp; backdrop setup</li>
              <li>✓ Setup charges vary flexibly according to your event</li>
            </ul>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/party-setup"
              className="inline-block rounded-xl bg-gold-500 px-6 py-3 text-sm font-bold text-navy-950 hover:bg-gold-400"
            >
              Book Event Decoration Setup →
            </Link>
          </div>
        </div>
      </section>

      {/* AI Gift Studio (Collapsible Gift Finder & Hamper Combo Builder) */}
      <WebAiGiftStudio />

      {/* Live Trending Gifts Strip */}
      <section className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-gold-600">
              Ready to Ship Today
            </span>
            <h2 className="text-2xl font-bold text-navy-900">Popular Gifts &amp; Combos</h2>
          </div>
          <Link href="/shop" className="text-sm font-semibold text-navy-900 hover:text-gold-600 hover:underline">
            View Full Catalog →
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {stockedProducts.slice(0, 4).map((p) => {
            const v = p.variants[0]!;
            const price = v.discountPrice ?? v.sellingPrice;
            const priceNum = Number(price);
            const mrpNum = Number(v.mrp);
            const discountPct = mrpNum > priceNum ? Math.round(((mrpNum - priceNum) / mrpNum) * 100) : 0;
            const avail = v.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0;
            return (
              <Link
                key={p.id}
                href={`/product/${p.slug}`}
                className="group flex flex-col justify-between rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 transition hover:-translate-y-0.5 hover:ring-gold-500"
              >
                <div>
                  <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-xl bg-navy-50 text-xs text-navy-700">
                    {discountPct > 0 && (
                      <span className="absolute left-2 top-2 z-10 rounded-full bg-gold-500 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-navy-950 shadow">
                        {discountPct}% OFF
                      </span>
                    )}
                    {p.images[0]?.url ? (
                      <img src={p.images[0].url} alt={p.name} className="h-full w-full object-cover" />
                    ) : (
                      <span className="font-semibold text-navy-800">{p.category.name}</span>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span
                      className="min-w-0 truncate text-[11px] font-medium text-slate-500"
                      title={p.category.name}
                    >
                      {p.category.name}
                    </span>
                    <StatusBadge label={`In Stock (${avail})`} tone="success" />
                  </div>
                  <h3 className="mt-1 font-bold text-navy-900 group-hover:text-gold-600">{p.name}</h3>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <div className="flex items-baseline gap-2">
                    <span className="text-base font-extrabold text-navy-900">₹{price}</span>
                    <span className="text-xs text-slate-400 line-through">₹{v.mrp}</span>
                  </div>
                  <span className="text-xs font-bold text-gold-600">Customise →</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Store Departments (Cultural, Bulk & Complete Gift Catalog) */}
      <section className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-gold-600">
              Indian Culture, Corporate Bulk &amp; Complete Gift Store
            </span>
            <h2 className="text-2xl font-bold text-navy-900">Shop by Department</h2>
          </div>
          <Link href="/shop" className="text-xs font-semibold text-navy-900 hover:text-gold-600 hover:underline">
            Browse All 125+ Categories →
          </Link>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(mainCategories.length > 0
            ? mainCategories
            : INITIAL_GIFT_CATEGORIES.slice(0, 7).map((c) => ({
                id: '',
                name: c.name,
                slug: c.slug,
                imageUrl: null,
              }))
          ).map((cat) => {
            const subs = cat.id ? (subcategoriesByParent.get(cat.id) ?? []) : [];
            const catHref = cat.id ? `/shop?categoryId=${encodeURIComponent(cat.id)}` : '/shop';
            const catImage = cat.imageUrl ?? CATEGORY_IMAGES[cat.slug] ?? null;
            const focusBadge = FOCUSED_DEPARTMENT_BADGE[cat.slug];
            return (
              <div
                key={cat.slug}
                className={`group flex flex-col justify-between overflow-hidden rounded-2xl bg-white shadow-sm transition hover:-translate-y-0.5 hover:ring-gold-500 ${
                  focusBadge ? 'ring-2 ring-gold-400/70' : 'ring-1 ring-navy-100'
                }`}
              >
                <div>
                  <Link href={catHref} className="relative block aspect-[4/3] w-full overflow-hidden bg-navy-50">
                    {catImage ? (
                      <img
                        src={catImage}
                        alt={cat.name}
                        className="h-full w-full object-cover object-center transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <CategoryArtworkHeader slug={cat.slug} />
                    )}
                    {focusBadge ? (
                      <span className="absolute left-2 top-2 rounded-full bg-gold-500 px-2.5 py-0.5 text-[10px] font-extrabold text-navy-950 shadow">
                        {focusBadge}
                      </span>
                    ) : null}
                    {subs.length > 0 ? (
                      <span className="absolute right-2 top-2 rounded-full bg-navy-950/85 px-2.5 py-0.5 text-[10px] font-bold text-gold-400 backdrop-blur-sm">
                        {subs.length} Subcategories
                      </span>
                    ) : null}
                  </Link>
                  <div className="p-4 pb-0">
                    <Link
                      href={catHref}
                      className="text-base font-bold text-navy-900 hover:text-gold-600"
                    >
                      {cat.name}
                    </Link>
                    {subs.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {subs.slice(0, 4).map((sub) => (
                          <Link
                            key={sub.id}
                            href={`/shop?categoryId=${encodeURIComponent(sub.id)}`}
                            className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-navy-800 hover:bg-gold-100"
                          >
                            {sub.name}
                          </Link>
                        ))}
                        {subs.length > 4 ? (
                          <span className="px-1 text-[11px] text-slate-400">
                            +{subs.length - 4} more
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="p-4 pt-3">
                  <Link
                    href={catHref}
                    className="inline-block text-xs font-bold text-gold-600 hover:underline"
                  >
                    Explore {cat.name} →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 13 Occasion & Surprise Collections */}
      <section
        id="occasion-collections"
        className="mt-12 rounded-3xl bg-navy-900 p-6 text-white ring-1 ring-gold-500/30 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-gold-400">
              Find the Perfect Surprise
            </span>
            <h2 className="text-2xl font-bold text-white">Occasion &amp; Recipient Collections</h2>
          </div>
          <Link href="/shop" className="text-xs font-semibold text-gold-400 hover:underline">
            View All →
          </Link>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {(occasionCollections.length > 0
            ? occasionCollections
            : INITIAL_GIFT_CATEGORIES.map((c) => ({ id: '', name: c.name, slug: c.slug }))
          ).map((occ) => (
            <Link
              key={occ.slug}
              href={occ.id ? `/shop?categoryId=${encodeURIComponent(occ.id)}` : '/shop'}
              className="rounded-xl border border-gold-500/25 bg-navy-950/60 px-3.5 py-3 text-xs font-semibold text-gold-100 transition hover:border-gold-400 hover:bg-navy-800"
            >
              {occ.name}
            </Link>
          ))}
        </div>
      </section>
      </main>
    </>
  );
}
