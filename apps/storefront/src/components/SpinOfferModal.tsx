'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCartStore } from '../stores/cart-store';
import { useCustomerAuthStore } from '../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

interface WheelSlice {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FLAT' | 'FREE_GIFT_WRAP';
  discountValue: number;
  minOrderAmount: number;
}

const SLICE_COLORS = ['#0B1D3B', '#EAB308', '#15315E', '#CA8A04', '#0E2448', '#FACC15'];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function getOrCreateSpinSessionKey(): string {
  if (typeof window === 'undefined') return 'server-session';
  const existing = window.localStorage.getItem('gso-spin-session');
  if (existing) return existing;
  const fresh = `spin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  window.localStorage.setItem('gso-spin-session', fresh);
  return fresh;
}

export function SpinOfferModal() {
  const pathname = usePathname();
  const accessToken = useCustomerAuthStore((s) => s.accessToken);
  const appliedCouponCode = useCartStore((s) => s.appliedCouponCode);
  const setAppliedCouponCode = useCartStore((s) => s.setAppliedCouponCode);

  const [slices, setSlices] = useState<WheelSlice[]>([]);
  const [open, setOpen] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [wonOffer, setWonOffer] = useState<WheelSlice | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hideFloating =
    pathname === '/cart' ||
    pathname === '/checkout' ||
    pathname === '/login' ||
    pathname === '/register';

  useEffect(() => {
    const onOpenSpin = () => setOpen(true);
    window.addEventListener('gso-open-spin', onOpenSpin);
    return () => window.removeEventListener('gso-open-spin', onOpenSpin);
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/offers/wheel`)
      .then((r) => r.json())
      .then((j: { success: boolean; data?: WheelSlice[] }) => {
        if (j.success && j.data) setSlices(j.data);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!wonOffer && appliedCouponCode && slices.length > 0) {
      const matched = slices.find((s) => s.code === appliedCouponCode);
      if (matched) setWonOffer(matched);
    }
  }, [wonOffer, appliedCouponCode, slices]);

  async function handleCopyCoupon(code: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const el = document.createElement('textarea');
        el.value = code;
        el.setAttribute('readonly', '');
        el.style.position = 'absolute';
        el.style.left = '-9999px';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  useEffect(() => {
    if (hideFloating || slices.length === 0) return;
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem('gso-spin-seen')) return;

    const timer = setTimeout(() => {
      window.localStorage.setItem('gso-spin-seen', '1');
      setOpen(true);
    }, 6000);
    return () => clearTimeout(timer);
  }, [hideFloating, slices.length]);

  async function handleSpin() {
    if (spinning || slices.length === 0) return;
    setError(null);
    setSpinning(true);

    try {
      const sessionKey = getOrCreateSpinSessionKey();
      const res = await fetch(`${API_BASE}/offers/spin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ sessionKey }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { alreadyClaimed: boolean; wonIndex: number; coupon: WheelSlice };
        error?: { message: string };
      };
      if (!json.success || !json.data) {
        setError(json.error?.message ?? 'Offer wheel unavailable right now.');
        setSpinning(false);
        return;
      }

      const { wonIndex, coupon } = json.data;
      const sliceAngle = 360 / slices.length;
      const targetCenter = wonIndex * sliceAngle + sliceAngle / 2;
      const desiredMod = (360 - targetCenter) % 360;
      const baseTurns = Math.ceil(rotation / 360) * 360 + 360 * 5;
      const finalRotation = baseTurns + desiredMod;
      setRotation(finalRotation);

      setTimeout(() => {
        setSpinning(false);
        setWonOffer(coupon);
        setAppliedCouponCode(coupon.code);
      }, 4500);
    } catch {
      setError('Unable to reach offer server right now.');
      setSpinning(false);
    }
  }

  if (slices.length === 0) return null;

  const sliceAngle = 360 / slices.length;

  return (
    <>
      {!hideFloating && !open ? (
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined') window.localStorage.setItem('gso-spin-seen', '1');
            setOpen(true);
          }}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-navy-900 px-4 py-2.5 text-xs font-extrabold text-gold-400 shadow-xl ring-2 ring-gold-500 transition hover:scale-105 hover:bg-navy-800"
        >
          <span>{appliedCouponCode ? `Offer: ${appliedCouponCode}` : 'Spin & Win Offer'}</span>
        </button>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-gradient-to-b from-navy-900 to-navy-950 p-6 text-white shadow-2xl ring-2 ring-gold-500/70">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close offer wheel"
              className="absolute right-4 top-4 rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-white/20"
            >
              ✕
            </button>

            <div className="text-center">
              <span className="inline-block rounded-full bg-gold-500/20 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-gold-400 ring-1 ring-gold-400/40">
                GiftSolutionOnline Exclusive
              </span>
              <h2 className="mt-2 text-2xl font-extrabold text-white">
                Spin &amp; Unlock Your Gift Offer
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                Spin once to win instant savings or free luxury wrapping — auto-applied at checkout!
              </p>
            </div>

            {error ? (
              <div className="mt-3 rounded-lg bg-rose-500/20 p-2.5 text-center text-xs text-rose-100 ring-1 ring-rose-400">
                {error}
              </div>
            ) : null}

            {/* SVG Spinning Wheel */}
            <div className="relative mx-auto mt-5 flex h-64 w-64 items-center justify-center">
              {/* Top Pointer */}
              <div
                className="absolute -top-2 left-1/2 z-20 -translate-x-1/2 border-x-[10px] border-t-[18px] border-x-transparent border-t-gold-400 drop-shadow"
              />
              <div
                style={{
                  transform: `rotate(${rotation}deg)`,
                  transition: spinning ? 'transform 4.4s cubic-bezier(0.17, 0.67, 0.12, 0.99)' : 'none',
                }}
                className="h-60 w-60 rounded-full ring-4 ring-gold-500 shadow-2xl"
              >
                <svg viewBox="0 0 200 200" className="h-full w-full rounded-full">
                  {slices.map((s, idx) => {
                    const startAngle = idx * sliceAngle;
                    const endAngle = startAngle + sliceAngle;
                    const fill = SLICE_COLORS[idx % SLICE_COLORS.length]!;
                    const isGold = idx % 2 === 1;
                    const midAngle = startAngle + sliceAngle / 2;
                    return (
                      <g key={s.id}>
                        {slices.length === 1 ? (
                          <circle cx="100" cy="100" r="99" fill={fill} stroke="#FAF8F4" strokeWidth="1" />
                        ) : (
                          <path
                            d={describeSlice(100, 100, 99, startAngle, endAngle)}
                            fill={fill}
                            stroke="#FAF8F4"
                            strokeWidth="1"
                          />
                        )}
                        <text
                          x="100"
                          y="32"
                          fill={isGold ? '#071327' : '#FEF9C3'}
                          fontSize="7.5"
                          fontWeight="800"
                          textAnchor="middle"
                          transform={`rotate(${midAngle} 100 100)`}
                        >
                          {s.code}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="100" cy="100" r="18" fill="#071327" stroke="#EAB308" strokeWidth="3" />
                  <text x="100" y="103" fill="#FACC15" fontSize="8" fontWeight="900" textAnchor="middle">
                    SPIN
                  </text>
                </svg>
              </div>
            </div>

            {wonOffer ? (
              <div className="mt-5 rounded-2xl border border-gold-400/60 bg-white/10 p-4 text-center">
                <div className="text-xs font-bold uppercase tracking-wider text-gold-400">
                  Congratulations! You Won
                </div>
                <div className="mt-1 text-lg font-extrabold text-white">{wonOffer.title}</div>
                <button
                  type="button"
                  onClick={() => void handleCopyCoupon(wonOffer.code)}
                  title="Copy coupon code"
                  aria-label="Copy coupon code"
                  className="mt-2 inline-flex items-center gap-2 rounded-lg bg-gold-500 px-3.5 py-1.5 font-mono text-sm font-black text-navy-950 transition hover:bg-gold-400"
                >
                  <span>{wonOffer.code}</span>
                  {copied ? (
                    <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-emerald-900">
                      <path
                        fillRule="evenodd"
                        d="M16.704 5.29a1 1 0 010 1.42l-7.5 7.5a1 1 0 01-1.414 0l-3.5-3.5a1 1 0 011.414-1.42L8.5 12.09l6.79-6.8a1 1 0 011.414 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-4 w-4">
                      <rect x="9" y="9" width="13" height="13" rx="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
                  )}
                  {copied ? <span className="font-sans text-[11px] font-bold">Copied</span> : null}
                </button>
                <p className="mt-1.5 text-[11px] text-slate-300">
                  Automatically saved to your bag (Min. order ₹{wonOffer.minOrderAmount}).
                </p>
                <div className="mt-3 flex gap-2">
                  <Link
                    href="/shop"
                    onClick={() => setOpen(false)}
                    className="flex-1 rounded-xl bg-gold-500 py-2.5 text-xs font-bold text-navy-950 hover:bg-gold-400"
                  >
                    Shop Gifts Now →
                  </Link>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-white/25 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={spinning}
                onClick={() => void handleSpin()}
                className="mt-5 w-full rounded-xl bg-gold-500 py-3 text-sm font-extrabold text-navy-950 shadow-lg transition hover:bg-gold-400 disabled:opacity-60"
              >
                {spinning ? 'Spinning the Wheel...' : 'Spin Now & Win →'}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
