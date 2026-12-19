interface CategoryArtworkHeaderProps {
  slug: string;
}

const ARTWORK_VARIANTS: Record<
  string,
  { bg: string; label: string; caption: string }
> = {
  'bulk-orders-corporate-gifting': {
    bg: 'from-navy-950 via-[#10264B] to-[#1D3557]',
    label: 'Bulk & Executive Combos',
    caption: 'Custom hampers · Office & Event Dispatch',
  },
  'gifting-items': {
    bg: 'from-[#162749] via-navy-900 to-[#223257]',
    label: 'Curated Gift Vault',
    caption: 'Perfumes · Handbags · Showpieces',
  },
  'personalised-printing-gifts': {
    bg: 'from-[#13294B] via-[#1B3358] to-navy-950',
    label: 'Custom Photo & Print Studio',
    caption: 'Mugs · Photo Lamps · Printed Keepsakes',
  },
  'party-celebration-decorations': {
    bg: 'from-navy-900 via-[#182F54] to-[#0D1E3A]',
    label: 'Party & Event Decor Supplies',
    caption: 'Balloons · Lights · Backdrop Kits',
  },
};

function VariantIcon({ slug }: { slug: string }) {
  if (slug === 'bulk-orders-corporate-gifting') {
    return (
      <svg viewBox="0 0 64 64" className="h-12 w-12 text-gold-400" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="8" y="24" width="22" height="26" rx="3" />
        <rect x="34" y="16" width="22" height="34" rx="3" />
        <path d="M19 24v26M8 34h22M45 16v34M34 28h22" />
        <path d="M15 24c-2-5 4-7 4-2 0-5 6-3 4 2M41 16c-2-5 4-7 4-2 0-5 6-3 4 2" />
      </svg>
    );
  }
  if (slug === 'personalised-printing-gifts') {
    return (
      <svg viewBox="0 0 64 64" className="h-12 w-12 text-gold-400" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="10" y="14" width="28" height="36" rx="4" />
        <circle cx="24" cy="27" r="5" />
        <path d="M15 43c2-5 16-5 18 0" />
        <rect x="42" y="26" width="12" height="20" rx="2" />
        <path d="M54 31h3a3 3 0 0 1 0 6h-3" />
      </svg>
    );
  }
  if (slug === 'party-celebration-decorations') {
    return (
      <svg viewBox="0 0 64 64" className="h-12 w-12 text-gold-400" fill="none" stroke="currentColor" strokeWidth="2">
        <ellipse cx="22" cy="24" rx="10" ry="12" />
        <ellipse cx="42" cy="20" rx="9" ry="11" />
        <path d="M22 36c-2 6 3 10 1 16M42 31c1 6-2 10 0 16" />
        <path d="M12 10l2 4 4 1-4 2-2 4-2-4-4-2 4-1z" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 text-gold-400" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="12" y="26" width="40" height="26" rx="4" />
      <rect x="10" y="20" width="44" height="8" rx="2" />
      <path d="M32 20v32M26 20c-6 0-9-7-3-9 5-1 9 5 9 9M38 20c6 0 9-7 3-9-5-1-9 5-9 9" />
    </svg>
  );
}

/** Custom Navy & Gold vector header for departments without a standalone studio photo. */
export function CategoryArtworkHeader({ slug }: CategoryArtworkHeaderProps) {
  const variant = ARTWORK_VARIANTS[slug] ?? {
    bg: 'from-navy-950 via-navy-900 to-navy-800',
    label: 'GiftCollection',
    caption: 'Curated Gift Selection',
  };

  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${variant.bg} px-4 text-center transition duration-500 group-hover:scale-105`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'radial-gradient(circle at 20% 20%, #eab308 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      />
      <div className="relative z-10 flex flex-col items-center">
        <VariantIcon slug={slug} />
        <span className="mt-1.5 text-xs font-bold tracking-wide text-gold-400">
          {variant.label}
        </span>
        <span className="text-[10px] text-gold-100/80">{variant.caption}</span>
      </div>
    </div>
  );
}
