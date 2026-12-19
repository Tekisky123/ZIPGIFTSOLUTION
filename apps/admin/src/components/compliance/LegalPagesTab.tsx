'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import type { ComplianceStatusDto, LegalPageDto } from './types';

interface Props {
  pages: LegalPageDto[];
  complianceStatus: ComplianceStatusDto;
  onPageSaved: (updated: LegalPageDto) => void;
}

export function LegalPagesTab({ pages, complianceStatus, onPageSaved }: Props) {
  const [selectedSlug, setSelectedSlug] = useState<string>(pages[0]?.slug ?? 'terms-and-conditions');
  const activePage = pages.find((p) => p.slug === selectedSlug) ?? pages[0];

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [contentMarkdown, setContentMarkdown] = useState('');
  const [requiresReview, setRequiresReview] = useState(true);
  const [isPublished, setIsPublished] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!activePage) return;
    setTitle(activePage.title);
    setSummary(activePage.summary ?? '');
    setContentMarkdown(activePage.contentMarkdown);
    setRequiresReview(activePage.requiresReview);
    setIsPublished(activePage.isPublished);
    setError(null);
    setMessage(null);
  }, [activePage?.id]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!activePage) return;
    setSaving(true);
    setError(null);
    setMessage(null);

    const res = await apiFetch<LegalPageDto>(`/compliance/admin/pages/${activePage.slug}`, {
      method: 'PUT',
      body: JSON.stringify({
        locale: activePage.locale,
        title: title.trim(),
        summary: summary.trim() || null,
        contentMarkdown,
        requiresReview,
        isPublished,
      }),
    });

    setSaving(false);
    if (!res.success || !res.data) {
      setError(res.error?.message ?? 'Failed to save legal page');
      return;
    }

    onPageSaved(res.data);
    setMessage(
      `Saved "${res.data.title}" (v${res.data.version})${res.data.isPublished ? ' — Published live.' : ' — Saved as Draft.'}`,
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="rounded-2xl border border-navy-100 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-bold text-navy-900">10 Statutory Legal Pages</h2>
        <div className="space-y-1.5">
          {pages.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => setSelectedSlug(p.slug)}
              className={`w-full rounded-xl border px-3 py-2 text-left text-xs transition ${
                p.slug === activePage?.slug
                  ? 'border-gold-500 bg-navy-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-navy-900 hover:border-gold-400 hover:bg-gold-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="truncate">{p.title}</span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                    p.isPublished
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {p.isPublished ? 'LIVE' : 'DRAFT'}
                </span>
              </div>
              <div
                className={`mt-1 flex items-center justify-between text-[10px] ${
                  p.slug === activePage?.slug ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                <span>v{p.version}</span>
                <span>{p.requiresReview ? 'Legal Review Flag' : 'Reviewed'}</span>
              </div>
            </button>
          ))}
        </div>
      </aside>

      {activePage && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="space-y-4 rounded-2xl border border-navy-100 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-navy-900">{activePage.title}</h2>
              <p className="text-xs text-slate-500">
                Slug: <code className="rounded bg-slate-100 px-1.5 py-0.5">{activePage.slug}</code> ·
                Version {activePage.version} · Last updated:{' '}
                {new Date(activePage.updatedAt).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              className="rounded-lg border border-navy-100 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
            >
              {showPreview ? 'Edit Markdown Source' : 'Preview Substituted Text'}
            </button>
          </div>

          {!complianceStatus.isBusinessInfoComplete && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              Publishing is locked until all mandatory fields in <strong>Business &amp; Officer Settings</strong> are completed without placeholders. You may edit and save drafts anytime.
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}
          {message && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              {message}
            </div>
          )}

          {showPreview ? (
            <div className="max-h-[520px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-navy-900">
              {activePage.renderedMarkdown}
            </div>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-1 text-xs font-semibold text-navy-900">
                  <span>Page Title</span>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-navy-900">
                  <span>Short Summary</span>
                  <input
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs font-semibold text-navy-900">
                <span>
                  Legal Content Markdown (Supported tokens:{' '}
                  <code className="font-normal text-slate-600">
                    {'{{legalBusinessName}}, {{brandName}}, {{shopAddress}}, {{supportPhone}}, {{businessEmail}}, {{grievanceOfficerName}}, {{grievanceOfficerEmail}}, {{grievanceOfficerPhone}}, {{gstinDisplay}}, {{fssaiDisplay}}'}
                  </code>
                  )
                </span>
                <textarea
                  required
                  rows={16}
                  value={contentMarkdown}
                  onChange={(e) => setContentMarkdown(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-3 font-mono text-xs leading-relaxed text-navy-900"
                />
              </label>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-navy-100 pt-4">
            <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-navy-900">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={requiresReview}
                  onChange={(e) => setRequiresReview(e.target.checked)}
                />
                <span>Flagged for Legal Review</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isPublished}
                  disabled={!complianceStatus.isBusinessInfoComplete && !isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                />
                <span>Publish Legal Page</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-gold-400 hover:bg-navy-800 disabled:opacity-60"
            >
              {saving ? 'Saving Document...' : 'Save Legal Page'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
