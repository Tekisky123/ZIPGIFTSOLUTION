'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import type { BusinessComplianceConfigDto, ComplianceStatusDto } from './types';

interface Props {
  config: BusinessComplianceConfigDto;
  complianceStatus: ComplianceStatusDto;
  onUpdated: (nextConfig: BusinessComplianceConfigDto, nextStatus: ComplianceStatusDto) => void;
}

export function BusinessConfigTab({ config, complianceStatus, onUpdated }: Props) {
  const [form, setForm] = useState({
    legalBusinessName: config.legalBusinessName,
    brandName: config.brandName,
    entityType: config.entityType,
    partnershipFirmAddress: config.partnershipFirmAddress,
    shopAddress: config.shopAddress,
    businessEmail: config.businessEmail,
    supportPhone: config.supportPhone,
    grievanceOfficerName: config.grievanceOfficerName,
    grievanceOfficerEmail: config.grievanceOfficerEmail,
    grievanceOfficerPhone: config.grievanceOfficerPhone,
    workingHours: config.workingHours,
    deliveryServiceAreas: config.deliveryServiceAreas,
    returnAddress: config.returnAddress,
    gstin: config.gstin ?? '',
    fssaiNumber: config.fssaiNumber ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm({
      legalBusinessName: config.legalBusinessName,
      brandName: config.brandName,
      entityType: config.entityType,
      partnershipFirmAddress: config.partnershipFirmAddress,
      shopAddress: config.shopAddress,
      businessEmail: config.businessEmail,
      supportPhone: config.supportPhone,
      grievanceOfficerName: config.grievanceOfficerName,
      grievanceOfficerEmail: config.grievanceOfficerEmail,
      grievanceOfficerPhone: config.grievanceOfficerPhone,
      workingHours: config.workingHours,
      deliveryServiceAreas: config.deliveryServiceAreas,
      returnAddress: config.returnAddress,
      gstin: config.gstin ?? '',
      fssaiNumber: config.fssaiNumber ?? '',
    });
  }, [config]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    const res = await apiFetch<{
      config: BusinessComplianceConfigDto;
      complianceStatus: ComplianceStatusDto;
    }>('/compliance/admin/business', {
      method: 'PUT',
      body: JSON.stringify({
        ...form,
        gstin: form.gstin.trim() || null,
        fssaiNumber: form.fssaiNumber.trim() || null,
      }),
    });

    setSaving(false);
    if (!res.success || !res.data) {
      setError(res.error?.message ?? 'Failed to save business compliance configuration');
      return;
    }

    onUpdated(res.data.config, res.data.complianceStatus);
    setSuccessMsg('Business & Grievance Officer configuration saved and synced across legal pages.');
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6 rounded-2xl border border-navy-100 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-navy-100 pb-4">
        <div>
          <h2 className="text-lg font-bold text-navy-900">
            Business Entity, Shop &amp; Grievance Officer Details
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Leave unobtained registrations blank until issued. All fields inject dynamically into your 10 storefront legal pages.
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            complianceStatus.isBusinessInfoComplete
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-amber-100 text-amber-800'
          }`}
        >
          {complianceStatus.isBusinessInfoComplete
            ? 'Mandatory Info Complete'
            : `${complianceStatus.missingMandatoryFields.length} Mandatory Placeholder(s) Remaining`}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {successMsg}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>Legal Business Name (Partnership Firm) *</span>
          <input
            required
            value={form.legalBusinessName}
            onChange={(e) => setForm({ ...form, legalBusinessName: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>Brand Name *</span>
          <input
            required
            value={form.brandName}
            onChange={(e) => setForm({ ...form, brandName: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>Entity Type *</span>
          <input
            required
            value={form.entityType}
            onChange={(e) => setForm({ ...form, entityType: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>Working Hours *</span>
          <input
            required
            value={form.workingHours}
            onChange={(e) => setForm({ ...form, workingHours: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-navy-900 md:col-span-2">
          <span>Partnership Firm Address *</span>
          <textarea
            required
            rows={2}
            value={form.partnershipFirmAddress}
            onChange={(e) => setForm({ ...form, partnershipFirmAddress: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>Physical Shop Address (Nanded) *</span>
          <textarea
            required
            rows={2}
            value={form.shopAddress}
            onChange={(e) => setForm({ ...form, shopAddress: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>Return &amp; Inspection Address *</span>
          <textarea
            required
            rows={2}
            value={form.returnAddress}
            onChange={(e) => setForm({ ...form, returnAddress: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>Official Business Email *</span>
          <input
            required
            value={form.businessEmail}
            onChange={(e) => setForm({ ...form, businessEmail: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>Customer Support Phone *</span>
          <input
            required
            value={form.supportPhone}
            onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>

        <label className="space-y-1 text-xs font-semibold text-navy-900 md:col-span-2">
          <span>Delivery Service Areas *</span>
          <textarea
            required
            rows={2}
            value={form.deliveryServiceAreas}
            onChange={(e) => setForm({ ...form, deliveryServiceAreas: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal text-navy-900"
          />
        </label>
      </div>

      <div className="rounded-xl border border-gold-400/50 bg-gold-50/40 p-4">
        <h3 className="text-sm font-bold text-navy-900">
          Statutory Grievance Officer Details (Consumer Protection E-Commerce Rules, 2020)
        </h3>
        <div className="mt-3 grid gap-4 md:grid-cols-3">
          <label className="space-y-1 text-xs font-semibold text-navy-900">
            <span>Grievance Officer Name *</span>
            <input
              required
              value={form.grievanceOfficerName}
              onChange={(e) => setForm({ ...form, grievanceOfficerName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-navy-900"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-navy-900">
            <span>Grievance Officer Email *</span>
            <input
              required
              value={form.grievanceOfficerEmail}
              onChange={(e) => setForm({ ...form, grievanceOfficerEmail: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-navy-900"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-navy-900">
            <span>Grievance Officer Phone *</span>
            <input
              required
              value={form.grievanceOfficerPhone}
              onChange={(e) => setForm({ ...form, grievanceOfficerPhone: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-navy-900"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="text-sm font-bold text-navy-900">
          Conditional Statutory Registrations (Enter ONLY Once Issued)
        </h3>
        <p className="mt-1 text-xs text-slate-600">
          Leave blank if not yet registered. Storefront disclosures will display a transparent verification-pending note instead of fabricating licence numbers.
        </p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-navy-900">
            <span>GSTIN (If Applicable)</span>
            <input
              placeholder="Leave blank if GST registration not yet obtained"
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-navy-900"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-navy-900">
            <span>FSSAI Licence / Registration Number (If Applicable)</span>
            <input
              placeholder="Required for chocolates/packaged food once obtained"
              value={form.fssaiNumber}
              onChange={(e) => setForm({ ...form, fssaiNumber: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-navy-900"
            />
          </label>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-gold-400 hover:bg-navy-800 disabled:opacity-60"
        >
          {saving ? 'Saving Business Settings...' : 'Save Business & Officer Settings'}
        </button>
      </div>
    </form>
  );
}
