import Link from 'next/link';
import { BrandLogo } from '@gso/ui';

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gold-500/30 pb-4">
        <BrandLogo subtitle="About GiftSolutionsOnline" />
        <Link href="/shop" className="text-sm font-semibold text-gold-600 hover:underline">
          ← Explore Gifts
        </Link>
      </div>
      <div className="space-y-4 rounded-2xl border border-gold-500/25 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-navy-900">About Us</h1>
        <p className="text-sm leading-relaxed text-slate-700">
          GiftSolutionsOnline began as a physical gift retail store in Nanded, Maharashtra, bringing curated celebration gifts, personalised keepsakes, party decoration setups, and thoughtful hampers directly from our inventory to customers both in-store and online.
        </p>
        <p className="text-sm leading-relaxed text-slate-700">
          We sell directly from our own stock and follow transparent Indian consumer protection, shipping, cancellation, return, privacy, and grievance redressal policies.
        </p>
        <div className="flex flex-wrap gap-3 pt-2 text-xs font-semibold">
          <Link href="/business-information" className="rounded-lg bg-navy-900 px-3.5 py-2 text-gold-400 hover:bg-navy-800">
            Business &amp; Legal Disclosure →
          </Link>
          <Link href="/contact" className="rounded-lg border border-navy-100 px-3.5 py-2 text-navy-900 hover:bg-gold-50">
            Contact Shop Desk
          </Link>
          <Link href="/grievance-redressal" className="rounded-lg border border-navy-100 px-3.5 py-2 text-navy-900 hover:bg-gold-50">
            Grievance Redressal Portal
          </Link>
        </div>
      </div>
    </main>
  );
}
