'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SAMPLE_MEDIA_CATEGORIES } from '@gso/validations';
import { apiFetch } from '../lib/api';
import { useAdminAuthStore } from '../stores/auth-store';
import { PaginationBar } from './PaginationBar';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export interface AdminSampleRow {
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
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

export function StudioSampleManager() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);

  const [samples, setSamples] = useState<AdminSampleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(SAMPLE_MEDIA_CATEGORIES[0]);
  const [subtitle, setSubtitle] = useState('');
  const [mediaType, setMediaType] = useState<'IMAGE' | 'VIDEO'>('IMAGE');
  const [mediaUrl, setMediaUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [turnaround, setTurnaround] = useState('1-Day Express');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [samplePage, setSamplePage] = useState(1);
  const [samplePageSize, setSamplePageSize] = useState(6);

  const sampleTotalPages = Math.max(1, Math.ceil(samples.length / samplePageSize));
  const safeSamplePage = Math.min(samplePage, sampleTotalPages);
  const pagedSamples = useMemo(
    () =>
      samples.slice(
        (safeSamplePage - 1) * samplePageSize,
        safeSamplePage * samplePageSize
      ),
    [samples, safeSamplePage, samplePageSize]
  );

  async function loadSamples() {
    setLoading(true);
    const res = await apiFetch<AdminSampleRow[]>('/orders/custom-samples');
    setLoading(false);
    if (!res.success) {
      setError(res.error?.message ?? 'Unable to load sample gallery');
      return;
    }
    setSamples(res.data ?? []);
  }

  useEffect(() => {
    void loadSamples();
  }, []);

  async function uploadRawFile(file: File): Promise<{ url: string; mediaType: 'IMAGE' | 'VIDEO' } | null> {
    const token = useAdminAuthStore.getState().accessToken;
    const headers: Record<string, string> = {
      'Content-Type': file.type || 'application/octet-stream',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/orders/custom-samples/upload`, {
      method: 'POST',
      headers,
      body: file,
      credentials: 'include',
    });

    const json = (await res.json()) as {
      success: boolean;
      data?: { url: string; mediaType: 'IMAGE' | 'VIDEO' };
      error?: { message: string };
    };

    if (!json.success || !json.data) {
      setError(json.error?.message ?? 'Upload failed');
      return null;
    }
    return json.data;
  }

  async function handleMainFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setMessage(null);

    const isVideo = file.type.startsWith('video/');
    if (isVideo && file.size > 30 * 1024 * 1024) {
      setError('Video file must be 30 MB or smaller (MP4 / WebM / MOV).');
      return;
    }
    if (!isVideo && file.size > 8 * 1024 * 1024) {
      setError('Image file must be 8 MB or smaller (JPG / PNG / WebP).');
      return;
    }

    setUploadingMedia(true);
    try {
      const uploaded = await uploadRawFile(file);
      if (uploaded) {
        setMediaUrl(uploaded.url);
        setMediaType(uploaded.mediaType);
        setMessage(`Uploaded ${uploaded.mediaType === 'VIDEO' ? 'sample video' : 'sample image'} successfully.`);
      }
    } catch {
      setError('Could not upload sample file.');
    } finally {
      setUploadingMedia(false);
      e.target.value = '';
    }
  }

  async function handleThumbFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) {
      setError('Video thumbnail must be a JPG, PNG, or WebP image under 8 MB.');
      return;
    }
    setUploadingThumb(true);
    setError(null);
    try {
      const uploaded = await uploadRawFile(file);
      if (uploaded) setThumbnailUrl(uploaded.url);
    } catch {
      setError('Could not upload thumbnail image.');
    } finally {
      setUploadingThumb(false);
      e.target.value = '';
    }
  }

  async function handleCreateSample(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!mediaUrl.trim()) {
      setError('Please upload a sample image or video first.');
      return;
    }

    setSaving(true);
    const res = await apiFetch<AdminSampleRow>('/orders/custom-samples', {
      method: 'POST',
      body: JSON.stringify({
        title: title.trim(),
        category,
        subtitle: subtitle.trim(),
        mediaType,
        mediaUrl: mediaUrl.trim(),
        thumbnailUrl: thumbnailUrl.trim() || null,
        instagramUrl: instagramUrl.trim() || null,
        turnaround: turnaround.trim() || '1-Day Express',
        estimatedPrice: estimatedPrice.trim() || null,
        isActive: true,
        sortOrder: 0,
      }),
    });
    setSaving(false);

    if (!res.success || !res.data) {
      setError(res.error?.message ?? 'Failed to publish sample');
      return;
    }

    setTitle('');
    setSubtitle('');
    setMediaUrl('');
    setThumbnailUrl('');
    setInstagramUrl('');
    setEstimatedPrice('');
    setMessage(`Sample "${res.data.title}" published! Customers can now see it under Our Sample Images & Video.`);
    await loadSamples();
  }

  async function handleToggleActive(row: AdminSampleRow) {
    setError(null);
    const res = await apiFetch<AdminSampleRow>(`/orders/custom-samples/${row.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !row.isActive }),
    });
    if (!res.success || !res.data) {
      setError(res.error?.message ?? 'Failed to update sample visibility');
      return;
    }
    setSamples((prev) => prev.map((s) => (s.id === row.id ? res.data! : s)));
  }

  async function handleDeleteSample(row: AdminSampleRow) {
    setError(null);
    const res = await apiFetch(`/orders/custom-samples/${row.id}`, { method: 'DELETE' });
    if (!res.success) {
      setError(res.error?.message ?? 'Failed to delete sample');
      return;
    }
    setSamples((prev) => prev.filter((s) => s.id !== row.id));
    setMessage(`Removed sample "${row.title}".`);
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {/* Upload Form */}
      <form
        onSubmit={(e) => void handleCreateSample(e)}
        className="grid gap-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:grid-cols-2"
      >
        <div className="space-y-4">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              1. Upload Sample Photo or Video (Published to Customer View)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload photos (JPG, PNG, WebP up to 8 MB) or real showcase videos (MP4, WebM, MOV up to 30 MB).
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
            onChange={(e) => void handleMainFileChange(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploadingMedia}
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-xl border-2 border-dashed border-gold-500/70 bg-gold-50/50 px-4 py-6 text-xs font-bold text-navy-900 hover:bg-gold-50 disabled:opacity-50"
          >
            {uploadingMedia
              ? 'Uploading Photo / Video...'
              : '+ Choose Sample Photo or Video from Computer / Phone'}
          </button>

          <div className="grid gap-2 sm:grid-cols-[1fr_110px]">
            <input
              type="text"
              value={mediaUrl}
              onChange={(e) => {
                const next = e.target.value;
                setMediaUrl(next);
                if (/\.(mp4|webm|mov)(\?|$)/i.test(next)) {
                  setMediaType('VIDEO');
                }
              }}
              placeholder="Or paste hosted Image / MP4 Video URL (https://...)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
            />
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as 'IMAGE' | 'VIDEO')}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold text-navy-900"
            >
              <option value="IMAGE">Photo</option>
              <option value="VIDEO">Video</option>
            </select>
          </div>

          {mediaUrl && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-navy-950 p-2">
              {mediaType === 'VIDEO' ? (
                <video
                  src={mediaUrl}
                  poster={thumbnailUrl || undefined}
                  controls
                  playsInline
                  className="max-h-60 w-full rounded-lg bg-black"
                />
              ) : (
                <img
                  src={mediaUrl}
                  alt="Uploaded sample preview"
                  className="max-h-60 w-full rounded-lg object-contain"
                />
              )}
            </div>
          )}

          {mediaType === 'VIDEO' && (
            <div>
              <input
                ref={thumbInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleThumbFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingThumb}
                onClick={() => thumbInputRef.current?.click()}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
              >
                {uploadingThumb
                  ? 'Uploading Thumbnail...'
                  : thumbnailUrl
                    ? 'Change Video Poster Image'
                    : '+ Optional: Upload Video Cover Photo'}
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h2 className="text-base font-bold text-navy-900">2. Sample Details</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Sample Title *</span>
              <input
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Royal Navy & Gold Resin Plaque"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Category *</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
              >
                {SAMPLE_MEDIA_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1 text-xs font-semibold text-navy-900">
            <span>What This Sample Includes *</span>
            <textarea
              required
              minLength={5}
              rows={3}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Describe the materials, size, box packing, greeting card or balloon props..."
              className="w-full rounded-lg border border-slate-300 p-3 text-xs font-normal"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Turnaround / Delivery Tag</span>
              <input
                value={turnaround}
                onChange={(e) => setTurnaround(e.target.value)}
                placeholder="1-Day Express"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Estimated Price Label (Optional)</span>
              <input
                value={estimatedPrice}
                onChange={(e) => setEstimatedPrice(e.target.value)}
                placeholder="e.g. Starting Rs. 899"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs font-semibold text-navy-900">
            <span>Optional Instagram Reel URL (if you also posted it on Instagram)</span>
            <input
              type="url"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              placeholder="https://www.instagram.com/reel/..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
            />
          </label>

          <button
            type="submit"
            disabled={saving || uploadingMedia || uploadingThumb || !mediaUrl}
            className="w-full rounded-xl bg-navy-900 py-3 text-sm font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
          >
            {saving ? 'Publishing Sample...' : 'Save & Show on Storefront →'}
          </button>
        </div>
      </form>

      {/* Existing Uploaded Samples */}
      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-navy-900">
            Uploaded Store Samples ({samples.length})
          </h2>
          <button
            type="button"
            onClick={() => void loadSamples()}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-navy-900 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading uploaded samples...</p>
        ) : samples.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No custom photos or videos uploaded yet. Upload your first real shop photo or reel above!
          </p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pagedSamples.map((s) => (
                <article
                  key={s.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  <div>
                    <div className="relative aspect-[4/3] bg-navy-950">
                      {s.mediaType === 'VIDEO' ? (
                        <video
                          src={s.mediaUrl}
                          poster={s.thumbnailUrl || undefined}
                          controls
                          playsInline
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img src={s.mediaUrl} alt={s.title} className="h-full w-full object-cover" />
                      )}
                      <span
                        className={`absolute left-2.5 top-2.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          s.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {s.isActive ? 'VISIBLE ON STORE' : 'HIDDEN'}
                      </span>
                    </div>
                    <div className="space-y-1 p-3.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-gold-700">
                        <span>{s.category}</span>
                        <span>{s.mediaType}</span>
                      </div>
                      <h3 className="text-sm font-bold text-navy-900">{s.title}</h3>
                      <p className="text-xs text-slate-600">{s.subtitle}</p>
                      {s.estimatedPrice && (
                        <div className="text-xs font-semibold text-navy-900">{s.estimatedPrice}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(s)}
                      className="rounded-lg border border-navy-100 px-3 py-1 text-xs font-semibold text-navy-900 hover:bg-gold-50"
                    >
                      {s.isActive ? 'Hide' : 'Show Live'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSample(s)}
                      className="rounded-lg border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <PaginationBar
              page={safeSamplePage}
              pageSize={samplePageSize}
              total={samples.length}
              totalPages={sampleTotalPages}
              itemLabel="samples"
              pageSizeOptions={[6, 12, 24]}
              onPageChange={setSamplePage}
              onPageSizeChange={(next) => {
                setSamplePageSize(next);
                setSamplePage(1);
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}
