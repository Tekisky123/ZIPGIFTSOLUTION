'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { customerApiFetch } from '../lib/api';

interface FooterBusinessInfo {
  config: {
    brandName: string;
    legalBusinessName: string;
    shopAddress: string;
    businessEmail: string;
    supportPhone: string;
    workingHours: string;
  };
}

export function SiteFooter() {
  const [info, setInfo] = useState<FooterBusinessInfo['config'] | null>(null);

  useEffect(() => {
    let active = true;
    customerApiFetch<FooterBusinessInfo>('/compliance/business')
      .then((res) => {
        if (active && res.success && res.data?.config) {
          setInfo(res.data.config);
        }
      })
      .catch(() => {
        // Non-blocking fallback for offline/loading states
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <footer className="mt-14 border-t border-gold-500/30 bg-navy-950 text-slate-200">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2.5">
            <div className="text-base font-bold tracking-tight text-white">
              {info?.brandName ?? 'GiftSolutionsOnline'}
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              {info?.legalBusinessName ?? 'GiftSolutionsOnline (Indian Partnership Retail Store)'}
            </p>
            <p className="text-xs leading-relaxed text-slate-400">
              Shop: {info?.shopAddress ?? 'Nanded, Maharashtra (Verify details in Business Info)'}
            </p>
            <p className="text-xs text-gold-400">
              {info?.supportPhone ?? 'Support Phone Pending'} · {info?.workingHours ?? 'Working Hours Pending'}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gold-400">COMPANY</h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link href="/about" className="hover:text-gold-400 hover:underline">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-gold-400 hover:underline">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link href="/shop" className="hover:text-gold-400 hover:underline">
                  Browse Gift Store
                </Link>
              </li>
              <li>
                <Link href="/custom-hamper" className="hover:text-gold-400 hover:underline">
                  Custom Hampers &amp; Party Setup
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gold-400">
              CUSTOMER SERVICE
            </h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link href="/shipping-delivery" className="hover:text-gold-400 hover:underline">
                  Shipping &amp; Delivery
                </Link>
              </li>
              <li>
                <Link href="/cancellation-policy" className="hover:text-gold-400 hover:underline">
                  Cancellation
                </Link>
              </li>
              <li>
                <Link href="/return-policy" className="hover:text-gold-400 hover:underline">
                  Returns &amp; Refunds
                </Link>
              </li>
              <li>
                <Link href="/exchange-policy" className="hover:text-gold-400 hover:underline">
                  Exchange Policy
                </Link>
              </li>
              <li>
                <Link href="/grievance-redressal" className="font-semibold text-gold-400 hover:underline">
                  Grievance Redressal
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gold-400">LEGAL</h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link href="/terms" className="hover:text-gold-400 hover:underline">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="hover:text-gold-400 hover:underline">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/business-information" className="hover:text-gold-400 hover:underline">
                  Business Information
                </Link>
              </li>
              <li>
                <Link href="/grievance-officer" className="hover:text-gold-400 hover:underline">
                  Customer Support &amp; Grievance Officer
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-navy-800 pt-5 text-[11px] text-slate-400">
          <span>
            © {new Date().getFullYear()} {info?.brandName ?? 'GiftSolutionsOnline'}. Nanded, Maharashtra, India.
          </span>
          <span>
            Consumer complaints acknowledged within 48 hours &amp; redressed within 1 month under Indian E-Commerce Rules.
          </span>
        </div>
      </div>
    </footer>
  );
}
