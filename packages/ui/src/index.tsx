import React from 'react';

export interface StatusBadgeProps {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'brand';
}

const TONE_CLASSES: Record<NonNullable<StatusBadgeProps['tone']>, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  brand: 'bg-[#FDF8E6] text-[#8A6508] border-[#D4AF37]/60',
};

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}

export interface BrandLogoProps {
  subtitle?: string;
  variant?: 'light' | 'dark';
}

export function BrandLogo({ subtitle, variant = 'light' }: BrandLogoProps) {
  const titleColor = variant === 'dark' ? 'text-white' : 'text-[#0B1D36]';
  const goldAccent = variant === 'dark' ? 'text-[#E6C65C]' : 'text-[#B08415]';
  const subColor = variant === 'dark' ? 'text-slate-300' : 'text-slate-500';

  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B1D36] to-[#17355E] text-sm font-bold text-[#E6C65C] shadow-sm ring-1 ring-[#D4AF37]/70">
        GS
      </div>
      <div className="leading-tight">
        <div className={`text-base font-bold tracking-tight ${titleColor}`}>
          GiftSolution<span className={goldAccent}>Online</span>
        </div>
        {subtitle ? <div className={`text-xs ${subColor}`}>{subtitle}</div> : null}
      </div>
    </div>
  );
}
