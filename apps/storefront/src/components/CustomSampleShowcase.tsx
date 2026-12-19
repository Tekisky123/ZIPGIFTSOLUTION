'use client';

import { useEffect, useMemo, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export interface StudioSampleItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  mediaType?: 'IMAGE' | 'VIDEO';
  imageUrl: string;
  thumbnailUrl?: string | null;
  instagramUrl?: string | null;
  turnaround: string;
  estimatedPrice?: string | null;
  highlights: string[];
  suggestedNote: string;
  isUploaded?: boolean;
}

interface ApiSampleRow {
  id: string;
  title: string;
  category: string;
  subtitle: string;
  mediaType: 'IMAGE' | 'VIDEO';
  mediaUrl: string;
  thumbnailUrl: string | null;
  instagramUrl: string | null;
  turnaround: string;
  estimatedPrice: string | null;
}

const BUILTIN_STUDIO_SAMPLES: StudioSampleItem[] = [
  {
    id: 'sample-navy-gold-hamper',
    category: 'Hampers',
    title: 'Signature Navy & Gold Celebration Hamper',
    subtitle: 'Rigid keepsake box, scented candle, velvet pouch, mini photo frame & ribbon wrap',
    mediaType: 'IMAGE',
    imageUrl: '/images/custom-hamper-card.jpg',
    turnaround: '1-Day Nanded Express',
    highlights: ['Rigid navy-gold box', 'Custom greeting note card', 'Shatter-safe packing'],
    suggestedNote:
      'Interested in Signature Navy & Gold Celebration Hamper style with custom photo frame & card.',
  },
  {
    id: 'sample-resin-keepsakes',
    category: 'Resin Art',
    title: 'Preserved Flower Epoxy Resin Coaster & Keychain Set',
    subtitle: 'Deep navy & 24k gold-flake poured resin photo coaster, monogram keychain & frame',
    mediaType: 'IMAGE',
    imageUrl: '/images/samples/resin-art-sample.jpg',
    turnaround: 'Pre-Book · Ready in 1 Day',
    highlights: ['Real dried flowers', 'Custom initials & gold foil', 'High-gloss UV coat'],
    suggestedNote:
      'Want custom navy & gold-flake epoxy resin art keepsake set with custom photo & initials.',
  },
  {
    id: 'sample-handmade-explosion-card',
    category: 'Greeting Cards',
    title: 'Handmade Explosion Box & Brass Wax-Seal Scrapbook Card',
    subtitle: 'Multi-flap navy-cream photo panels, layered greeting card & ribbon closures',
    mediaType: 'IMAGE',
    imageUrl: '/images/samples/handmade-card-sample.jpg',
    turnaround: '1-Day Express Crafting',
    highlights: ['Personalised photos inside', 'Handwritten wishes', 'Luxury wax-seal finish'],
    suggestedNote:
      'Looking for handmade navy & cream explosion box + scrapbook greeting card with personal photos.',
  },
  {
    id: 'sample-surprise-teddy-watch',
    category: 'Surprise & Event',
    title: 'Complete Surprise Box (Teddy, Watch & Perfume)',
    subtitle: 'Romantic midnight-blue ribbon boxes styled for boyfriend, girlfriend, wife or husband',
    mediaType: 'IMAGE',
    imageUrl: '/images/surprise-gifts-slide.jpg',
    turnaround: 'Scheduled Surprise Delivery',
    highlights: ['Multi-gift coordination', 'Silk ribbon wrapping', 'WhatsApp live dispatch tracking'],
    suggestedNote: 'Need complete surprise box combo (watch + teddy + perfume) with custom ribbon packing.',
  },
  {
    id: 'sample-festive-wedding-basket',
    category: 'Hampers',
    title: 'Festive & Wedding Ethnic Thali / Potli Gift Hamper',
    subtitle: 'Brocade potli bags, dry-fruit jars, marigold accents & celebratory brass tray setup',
    mediaType: 'IMAGE',
    imageUrl: '/images/categories/wedding-culture-traditions.jpg',
    turnaround: 'Bulk & Single Orders',
    highlights: ['Return-gift bulk friendly', 'Custom potli & box tones', 'Diya & floral styling'],
    suggestedNote:
      'Interested in wedding / festive return gift hamper with potli bags and dry-fruit bowls.',
  },
  {
    id: 'sample-party-balloon-arch',
    category: 'Party Decoration',
    title: 'Birthday & Anniversary Fairy-Light Balloon Arch Setup',
    subtitle: '3–4 hour pre-event venue installation by our delivery team across Nanded',
    mediaType: 'IMAGE',
    imageUrl: '/images/party-decor-setup.jpg',
    turnaround: 'Setup 3–4 Hours Before Event',
    highlights: ['Navy, gold & pearl balloons', 'Warm fairy-light curtain', 'On-site team installation'],
    suggestedNote:
      'Want home birthday / anniversary fairy-light balloon arch decoration + hamper add-on.',
  },
];

interface CustomSampleShowcaseProps {
  onUseSampleForQuote: (sample: StudioSampleItem) => void;
  onBuildComboFromSample: () => void;
}

export function CustomSampleShowcase({
  onUseSampleForQuote,
  onBuildComboFromSample,
}: CustomSampleShowcaseProps) {
  const [uploadedSamples, setUploadedSamples] = useState<StudioSampleItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [reelIndex, setReelIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [lightboxItem, setLightboxItem] = useState<StudioSampleItem | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/storefront/samples`)
      .then((r) => r.json())
      .then((json: { success: boolean; data?: ApiSampleRow[] }) => {
        if (!json.success || !json.data) return;
        const mapped: StudioSampleItem[] = json.data.map((row) => ({
          id: row.id,
          category: row.category,
          title: row.title,
          subtitle: row.subtitle,
          mediaType: row.mediaType,
          imageUrl: row.mediaUrl,
          thumbnailUrl: row.thumbnailUrl,
          instagramUrl: row.instagramUrl,
          turnaround: row.turnaround,
          estimatedPrice: row.estimatedPrice,
          highlights: [
            row.estimatedPrice ? `Estimate: ${row.estimatedPrice}` : 'Custom craft & gift packing',
            row.turnaround,
            row.mediaType === 'VIDEO' ? 'Real shop showcase video' : 'Real shop photo',
          ],
          suggestedNote: `Interested in "${row.title}" (${row.category}). ${row.subtitle}`,
          isUploaded: true,
        }));
        setUploadedSamples(mapped);
      })
      .catch(() => undefined);
  }, []);

  const allSamples = useMemo(
    () => [...uploadedSamples, ...BUILTIN_STUDIO_SAMPLES],
    [uploadedSamples],
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(allSamples.map((s) => s.category)))],
    [allSamples],
  );

  useEffect(() => {
    if (!isPlaying || allSamples.length === 0) return;
    const current = allSamples[reelIndex % allSamples.length];
    if (current?.mediaType === 'VIDEO') return;
    const timer = window.setInterval(() => {
      setReelIndex((prev) => (prev + 1) % allSamples.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isPlaying, reelIndex, allSamples]);

  const currentReel = allSamples[reelIndex % allSamples.length]!;
  const visibleSamples =
    selectedCategory === 'All'
      ? allSamples
      : allSamples.filter((item) => item.category === selectedCategory);

  return (
    <section className="mt-6 space-y-6">
      {/* Studio Video & Sample Lookbook Player */}
      <div className="overflow-hidden rounded-2xl border border-gold-500/40 bg-navy-950 text-white shadow-sm">
        <div className="grid min-w-0 lg:grid-cols-[1.15fr_1fr]">
          <div className="relative min-w-0 bg-navy-900">
            <div className="relative aspect-[4/3] w-full overflow-hidden sm:aspect-[16/10]">
              {currentReel.mediaType === 'VIDEO' ? (
                <video
                  key={currentReel.id}
                  src={currentReel.imageUrl}
                  poster={currentReel.thumbnailUrl || undefined}
                  controls
                  playsInline
                  autoPlay
                  muted
                  loop
                  className="h-full w-full bg-black object-cover"
                />
              ) : (
                <img
                  key={currentReel.id}
                  src={currentReel.imageUrl}
                  alt={currentReel.title}
                  className="h-full w-full object-cover transition-transform duration-700"
                />
              )}
              <div className="pointer-events-none hidden bg-gradient-to-t from-navy-950/90 via-transparent to-transparent sm:absolute sm:inset-0 sm:block" />

              <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5 sm:left-4 sm:top-4 sm:gap-2">
                <span className="rounded-full bg-gold-500 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-navy-950 sm:px-3 sm:py-1 sm:text-[11px]">
                  {currentReel.mediaType === 'VIDEO' ? 'Sample Video' : 'Studio Sample'} ·{' '}
                  {(reelIndex % allSamples.length) + 1}/{allSamples.length}
                </span>
                <span className="hidden rounded-full bg-navy-900/80 px-2.5 py-1 text-[11px] font-semibold text-gold-400 sm:inline-block">
                  {currentReel.turnaround}
                </span>
              </div>
            </div>

            <div className="space-y-2 bg-navy-900/95 p-3.5 sm:absolute sm:bottom-0 sm:left-0 sm:right-0 sm:bg-transparent sm:p-4">
              <div className="flex gap-1.5">
                {allSamples.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Preview ${s.title}`}
                    onClick={() => setReelIndex(idx)}
                    className={`h-1.5 flex-1 rounded-full transition ${
                      idx === reelIndex % allSamples.length
                        ? 'bg-gold-400'
                        : 'bg-white/30 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-gold-400 sm:text-xs">
                    {currentReel.category}
                  </div>
                  <div className="truncate text-sm font-bold text-white sm:text-lg">
                    {currentReel.title}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  {currentReel.mediaType !== 'VIDEO' && (
                    <button
                      type="button"
                      onClick={() => setIsPlaying((p) => !p)}
                      className="rounded-lg border border-white/25 bg-navy-900/85 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-navy-800 sm:px-3 sm:text-xs"
                    >
                      {isPlaying ? '❚❚ Pause' : '▶ Play'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setReelIndex((prev) => (prev - 1 + allSamples.length) % allSamples.length)
                    }
                    className="rounded-lg border border-white/25 bg-navy-900/85 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-navy-800"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    onClick={() => setReelIndex((prev) => (prev + 1) % allSamples.length)}
                    className="rounded-lg border border-white/25 bg-navy-900/85 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-navy-800"
                  >
                    →
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col justify-between p-4 sm:p-6">
            <div className="space-y-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-gold-400">
                  Handcrafted Studio Lookbook
                </div>
                <h2 className="mt-1 text-xl font-bold text-white">{currentReel.title}</h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {currentReel.subtitle}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Sample Highlights
                </div>
                <ul className="space-y-1.5 text-xs text-slate-200">
                  {currentReel.highlights.map((pt) => (
                    <li key={pt} className="flex items-center gap-2">
                      <span className="text-gold-400">✓</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {currentReel.instagramUrl && (
                <a
                  href={currentReel.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block rounded-lg border border-gold-400/60 px-3 py-1.5 text-xs font-semibold text-gold-400 hover:bg-gold-500/10"
                >
                  Watch Reel on Instagram →
                </a>
              )}
            </div>

            <div className="mt-6 space-y-2.5 border-t border-navy-800 pt-4">
              <button
                type="button"
                onClick={() => onUseSampleForQuote(currentReel)}
                className="w-full rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-bold text-navy-950 hover:bg-gold-400"
              >
                Request Custom Quote Like This Sample →
              </button>
              <button
                type="button"
                onClick={onBuildComboFromSample}
                className="w-full rounded-xl border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Or Combine Ready Stocked Products Now
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Filterable Sample Photos & Videos Grid */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Our Sample Photos &amp; Videos ({allSamples.length})
            </h2>
            <p className="text-xs text-slate-500">
              Watch our shop sample videos or zoom photos to see exact finish &amp; packing, then request a custom price quote.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat
                    ? 'bg-navy-900 text-gold-400'
                    : 'border border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleSamples.map((sample) => (
            <article
              key={sample.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-gold-500/25 bg-white shadow-sm transition hover:border-gold-500"
            >
              <div>
                {sample.mediaType === 'VIDEO' ? (
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-black">
                    <video
                      src={sample.imageUrl}
                      poster={sample.thumbnailUrl || undefined}
                      controls
                      playsInline
                      className="h-full w-full object-cover"
                    />
                    <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-navy-900/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold-400">
                      VIDEO · {sample.category}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setLightboxItem(sample)}
                    className="group relative block aspect-[4/3] w-full overflow-hidden bg-slate-100 text-left"
                  >
                    <img
                      src={sample.imageUrl}
                      alt={sample.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-navy-900/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold-400">
                      {sample.category}
                    </span>
                    <span className="absolute bottom-2.5 right-2.5 rounded-lg bg-navy-950/80 px-2.5 py-1 text-[10px] font-semibold text-white">
                      Click to Zoom
                    </span>
                  </button>
                )}

                <div className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-gold-700">
                    <span>{sample.turnaround}</span>
                    {sample.estimatedPrice && (
                      <span className="text-navy-900">{sample.estimatedPrice}</span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-navy-900">{sample.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-600">{sample.subtitle}</p>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 bg-slate-50/70 p-3">
                <button
                  type="button"
                  onClick={() => onUseSampleForQuote(sample)}
                  className="w-full rounded-xl bg-navy-900 px-3 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800"
                >
                  Use as Reference &amp; Request Quote →
                </button>
                {sample.instagramUrl && (
                  <a
                    href={sample.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block w-full rounded-lg border border-navy-100 bg-white py-1.5 text-center text-[11px] font-semibold text-navy-900 hover:bg-gold-50"
                  >
                    View on Instagram →
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/85 p-4"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="max-w-2xl overflow-hidden rounded-2xl border border-gold-500/40 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-navy-900">
              {lightboxItem.mediaType === 'VIDEO' ? (
                <video
                  src={lightboxItem.imageUrl}
                  poster={lightboxItem.thumbnailUrl || undefined}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[68vh] w-full bg-black"
                />
              ) : (
                <img
                  src={lightboxItem.imageUrl}
                  alt={lightboxItem.title}
                  className="max-h-[68vh] w-full object-contain"
                />
              )}
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                className="absolute right-3 top-3 rounded-lg bg-navy-950/90 px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-800"
              >
                Close ✕
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="text-sm font-bold text-navy-900">{lightboxItem.title}</div>
                <div className="text-xs text-slate-600">{lightboxItem.subtitle}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const chosen = lightboxItem;
                  setLightboxItem(null);
                  onUseSampleForQuote(chosen);
                }}
                className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800"
              >
                Request Estimate Like This →
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
