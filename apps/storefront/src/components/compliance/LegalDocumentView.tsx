'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@gso/ui';
import { customerApiFetch } from '../../lib/api';

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  relatedSlug: string;
}

interface LegalPagePayload {
  page: {
    id: string;
    slug: string;
    locale: string;
    title: string;
    summary: string | null;
    renderedMarkdown: string;
    version: number;
    isPublished: boolean;
    requiresReview: boolean;
    publishedAt: string | null;
    updatedAt: string;
  };
  businessConfig: {
    legalBusinessName: string;
    brandName: string;
    entityType: string;
    shopAddress: string;
    businessEmail: string;
    supportPhone: string;
    grievanceOfficerName: string;
    grievanceOfficerEmail: string;
    grievanceOfficerPhone: string;
    workingHours: string;
    deliveryServiceAreas: string;
  };
  complianceStatus: {
    isBusinessInfoComplete: boolean;
  };
  faqs: FaqItem[];
}

const LEGAL_NAV_LINKS = [
  { slug: 'terms-and-conditions', href: '/terms', label: 'Terms & Conditions' },
  { slug: 'privacy-policy', href: '/privacy-policy', label: 'Privacy Policy' },
  { slug: 'shipping-and-delivery', href: '/shipping-delivery', label: 'Shipping & Delivery' },
  { slug: 'cancellation-policy', href: '/cancellation-policy', label: 'Cancellation Policy' },
  { slug: 'return-and-refund', href: '/return-policy', label: 'Returns & Refunds' },
  { slug: 'exchange-policy', href: '/exchange-policy', label: 'Exchange Policy' },
  { slug: 'contact-us', href: '/contact', label: 'Contact Us' },
  { slug: 'grievance-redressal', href: '/grievance-redressal', label: 'Grievance Redressal' },
  { slug: 'business-information', href: '/business-information', label: 'Business Information' },
  { slug: 'grievance-officer', href: '/grievance-officer', label: 'Customer Support & Officer' },
];

const SLUG_TO_ROUTE: Record<string, string> = Object.fromEntries(
  LEGAL_NAV_LINKS.map((item) => [item.slug, item.href]),
);

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={keyIdx++} className="font-semibold text-navy-900">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={keyIdx++} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-navy-900">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const label = linkMatch[1]!;
        const href = linkMatch[2]!;
        parts.push(
          <Link key={keyIdx++} href={href} className="font-semibold text-gold-700 underline hover:text-navy-900">
            {label}
          </Link>,
        );
      } else {
        parts.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function MarkdownBlocks({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let listBuffer: { ordered: boolean; items: string[] } | null = null;

  function flushList(keyBase: number) {
    if (!listBuffer) return;
    const Tag = listBuffer.ordered ? 'ol' : 'ul';
    elements.push(
      <Tag
        key={`list-${keyBase}`}
        className={`my-3 space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700 ${
          listBuffer.ordered ? 'list-decimal' : 'list-disc'
        }`}
      >
        {listBuffer.items.map((item, idx) => (
          <li key={idx}>{renderInlineMarkdown(item)}</li>
        ))}
      </Tag>,
    );
    listBuffer = null;
  }

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(index);
      return;
    }

    const bulletMatch = /^[-*]\s+(.+)$/.exec(line);
    const numMatch = /^\d+\.\s+(.+)$/.exec(line);

    if (bulletMatch) {
      if (!listBuffer || listBuffer.ordered) {
        flushList(index);
        listBuffer = { ordered: false, items: [] };
      }
      listBuffer.items.push(bulletMatch[1]!);
      return;
    }

    if (numMatch) {
      if (!listBuffer || !listBuffer.ordered) {
        flushList(index);
        listBuffer = { ordered: true, items: [] };
      }
      listBuffer.items.push(numMatch[1]!);
      return;
    }

    flushList(index);

    if (line.startsWith('# ')) {
      elements.push(
        <h1 key={index} className="mt-2 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
          {renderInlineMarkdown(line.slice(2))}
        </h1>,
      );
    } else if (line.startsWith('## ')) {
      elements.push(
        <h2 key={index} className="mt-6 border-b border-gold-500/25 pb-2 text-lg font-bold text-navy-900">
          {renderInlineMarkdown(line.slice(3))}
        </h2>,
      );
    } else if (line.startsWith('### ')) {
      elements.push(
        <h3 key={index} className="mt-4 text-base font-bold text-navy-900">
          {renderInlineMarkdown(line.slice(4))}
        </h3>,
      );
    } else if (line.startsWith('> ')) {
      elements.push(
        <blockquote
          key={index}
          className="my-4 rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-950"
        >
          {renderInlineMarkdown(line.slice(2))}
        </blockquote>,
      );
    } else {
      elements.push(
        <p key={index} className="my-3 text-sm leading-relaxed text-slate-700">
          {renderInlineMarkdown(line)}
        </p>,
      );
    }
  });

  flushList(lines.length + 1);
  return <div>{elements}</div>;
}

export function LegalDocumentView({
  slug,
  childrenBelowDocument,
}: {
  slug: string;
  childrenBelowDocument?: React.ReactNode;
}) {
  const [locale, setLocale] = useState<'en' | 'hi' | 'mr'>('en');
  const [data, setData] = useState<LegalPagePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [faqQuery, setFaqQuery] = useState('');
  const [faqCategory, setFaqCategory] = useState('ALL');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    customerApiFetch<LegalPagePayload>(`/compliance/pages/${slug}?locale=${locale}`)
      .then((res) => {
        if (!active) return;
        if (!res.success || !res.data) {
          setError(res.error?.message ?? 'Unable to load legal document');
          return;
        }
        setData(res.data);
      })
      .catch(() => {
        if (active) setError('Unable to load legal document right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, locale]);

  const faqCategories = useMemo(() => {
    if (!data?.faqs) return ['ALL'];
    return ['ALL', ...Array.from(new Set(data.faqs.map((f) => f.category)))];
  }, [data?.faqs]);

  const filteredFaqs = useMemo(() => {
    if (!data?.faqs) return [];
    const q = faqQuery.trim().toLowerCase();
    return data.faqs.filter((f) => {
      const catOk = faqCategory === 'ALL' || f.category === faqCategory;
      const queryOk =
        !q ||
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [data?.faqs, faqQuery, faqCategory]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-gold-500/30 pb-4">
        <BrandLogo subtitle="Policies, Compliance & Customer Support" />
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-navy-100 bg-white p-1 text-xs">
            <button
              type="button"
              onClick={() => setLocale('en')}
              className={`rounded px-2.5 py-1 font-semibold ${
                locale === 'en' ? 'bg-navy-900 text-gold-400' : 'text-navy-700 hover:bg-slate-100'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLocale('hi')}
              className={`rounded px-2.5 py-1 font-semibold ${
                locale === 'hi' ? 'bg-navy-900 text-gold-400' : 'text-navy-700 hover:bg-slate-100'
              }`}
              title="Hindi translation structure ready (defaults to English until published)"
            >
              हिन्दी
            </button>
            <button
              type="button"
              onClick={() => setLocale('mr')}
              className={`rounded px-2.5 py-1 font-semibold ${
                locale === 'mr' ? 'bg-navy-900 text-gold-400' : 'text-navy-700 hover:bg-slate-100'
              }`}
              title="Marathi translation structure ready (defaults to English until published)"
            >
              मराठी
            </button>
          </div>
          <Link
            href="/shop"
            className="rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-gold-400 hover:bg-navy-800"
          >
            ← Back to Store
          </Link>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="space-y-4">
          <div className="rounded-2xl border border-gold-500/30 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-navy-900">
              Legal &amp; Policy Directory
            </h2>
            <nav className="space-y-1">
              <Link
                href="/about"
                className="block rounded-lg px-3 py-2 text-xs font-semibold text-navy-700 hover:bg-gold-50 hover:text-navy-900"
              >
                About Us
              </Link>
              {LEGAL_NAV_LINKS.map((item) => {
                const isActive = item.slug === slug;
                return (
                  <Link
                    key={item.slug}
                    href={item.href}
                    className={`block rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-navy-900 text-gold-400'
                        : 'text-navy-700 hover:bg-gold-50 hover:text-navy-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="rounded-2xl border border-navy-100 bg-navy-900 p-4 text-white shadow-sm">
            <div className="text-xs font-bold uppercase tracking-wider text-gold-400">
              Need Formal Resolution?
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
              Trackable complaints are acknowledged within 48 hours and resolved within 1 month.
            </p>
            <Link
              href="/grievance-redressal"
              className="mt-3 inline-block rounded-lg bg-gold-500 px-3 py-2 text-xs font-bold text-navy-950 hover:bg-gold-400"
            >
              Open Grievance Portal →
            </Link>
          </div>
        </aside>

        <div className="space-y-8">
          {locale !== 'en' && (
            <div className="rounded-xl border border-navy-100 bg-navy-50 px-4 py-2.5 text-xs text-navy-900">
              Hindi / Marathi policy packs are architecturally enabled. Displaying authoritative English text until regional translation is published by the store administrator.
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border border-gold-500/25 bg-white p-10 text-center text-sm text-slate-500">
              Loading policy document...
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
              {error}
            </div>
          ) : data ? (
            <article className="rounded-2xl border border-gold-500/30 bg-white p-6 shadow-sm sm:p-8">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs text-slate-500">
                <span>
                  Document Version <strong>v{data.page.version}</strong> · Last Updated:{' '}
                  {new Date(data.page.updatedAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${
                    data.page.isPublished && data.complianceStatus.isBusinessInfoComplete
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {data.page.isPublished && data.complianceStatus.isBusinessInfoComplete
                    ? 'Verified & Published'
                    : 'Draft / Verification Pending'}
                </span>
              </div>

              {(!data.page.isPublished || !data.complianceStatus.isBusinessInfoComplete) && (
                <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                  <strong>Compliance Notice:</strong> Some entity, address, or statutory registration fields currently carry pending-verification placeholders until completed by the GiftSolutionsOnline store administrator.
                </div>
              )}

              <MarkdownBlocks markdown={data.page.renderedMarkdown} />
            </article>
          ) : null}

          {childrenBelowDocument}

          {/* Searchable FAQ Section */}
          {data?.faqs && data.faqs.length > 0 && (
            <section className="rounded-2xl border border-gold-500/30 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-navy-900">
                    Frequently Asked Questions
                  </h2>
                  <p className="text-xs text-slate-600">
                    Quick answers on Nanded delivery, 3–4 hr party setups, custom gifts, refunds &amp; grievances.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="search"
                    value={faqQuery}
                    onChange={(e) => setFaqQuery(e.target.value)}
                    placeholder="Search FAQs..."
                    aria-label="Search Frequently Asked Questions"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-navy-900"
                  />
                  <select
                    value={faqCategory}
                    onChange={(e) => setFaqCategory(e.target.value)}
                    aria-label="Filter FAQ category"
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-navy-900"
                  >
                    {faqCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat === 'ALL' ? 'All Topics' : cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4 divide-y divide-slate-100">
                {filteredFaqs.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">
                    No FAQ items matched &ldquo;{faqQuery}&rdquo;.
                  </p>
                ) : (
                  filteredFaqs.map((faq) => (
                    <details key={faq.id} className="group py-3">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-navy-900">
                        <span>{faq.question}</span>
                        <span className="shrink-0 rounded bg-gold-50 px-2 py-0.5 text-[11px] font-medium text-navy-700">
                          {faq.category}
                        </span>
                      </summary>
                      <div className="mt-2 text-xs leading-relaxed text-slate-600">
                        <p>{faq.answer}</p>
                        {SLUG_TO_ROUTE[faq.relatedSlug] && (
                          <Link
                            href={SLUG_TO_ROUTE[faq.relatedSlug]!}
                            className="mt-1.5 inline-block font-semibold text-gold-700 hover:underline"
                          >
                            Read full policy →
                          </Link>
                        )}
                      </div>
                    </details>
                  ))
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
