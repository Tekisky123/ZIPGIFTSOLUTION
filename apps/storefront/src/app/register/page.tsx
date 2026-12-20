'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { INDIAN_STATES } from '@gso/shared';
import { BrandLogo } from '@gso/ui';
import { registerCustomerSchema } from '@gso/validations';
import {
  WebAddressLocationPicker,
  WebAddressTypeChips,
} from '../../components/WebAddressLocationPicker';
import { type CustomerUser, useCustomerAuthStore } from '../../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

type RegisterField = 'fullName' | 'email' | 'phone' | 'password';

function sanitizeNextPath(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }
  return '/';
}

function mapRegisterErrors(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): Partial<Record<RegisterField, string>> {
  const next: Partial<Record<RegisterField, string>> = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (
      (field === 'fullName' || field === 'email' || field === 'phone' || field === 'password') &&
      !next[field]
    ) {
      next[field] = issue.message;
    }
  }
  return next;
}

function CustomerRegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const setSession = useCustomerAuthStore((s) => s.setSession);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [includeAddress, setIncludeAddress] = useState(false);
  const [addressLabel, setAddressLabel] = useState('Home');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('Nanded');
  const [pincode, setPincode] = useState('431601');
  const [stateCode, setStateCode] = useState('27');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<RegisterField, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function buildPayload() {
    const stateObj = INDIAN_STATES.find((s) => s.code === stateCode);
    const hasAddress = includeAddress && addressLine1.trim().length >= 3;
    return {
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.replace(/\s+/g, '').trim(),
      password,
      ...(hasAddress
        ? {
            address: {
              label: addressLabel || 'Home',
              line1: addressLine1.trim(),
              line2: addressLine2.trim() || undefined,
              city: city.trim() || 'Nanded',
              state: stateObj?.name ?? 'Maharashtra',
              stateCode,
              pincode: pincode.trim() || '431601',
            },
          }
        : {}),
    };
  }

  function validateField(field: RegisterField) {
    const parsed = registerCustomerSchema.safeParse(buildPayload());
    if (parsed.success) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
      return;
    }
    const mapped = mapRegisterErrors(parsed.error.issues);
    setFieldErrors((prev) => ({ ...prev, [field]: mapped[field] }));
  }

  function clearField(field: RegisterField) {
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    if (error) setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = registerCustomerSchema.safeParse(buildPayload());
    if (!parsed.success) {
      const mapped = mapRegisterErrors(parsed.error.issues);
      setFieldErrors(mapped);
      const firstIssue = Object.values(mapped)[0];
      setError(firstIssue ? `Please check highlighted fields: ${firstIssue}` : 'Invalid input');
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { accessToken: string; user: CustomerUser };
        error?: { message: string; details?: { fieldErrors?: Record<string, string[]> } };
      };
      if (!json.success || !json.data) {
        const serverFields = json.error?.details?.fieldErrors;
        if (serverFields) {
          setFieldErrors({
            fullName: serverFields.fullName?.[0],
            email: serverFields.email?.[0],
            phone: serverFields.phone?.[0],
            password: serverFields.password?.[0],
          });
        }
        setError(json.error?.message ?? 'Registration failed');
        return;
      }
      setSession(json.data.accessToken, json.data.user);
      router.push(nextPath);
    } catch {
      setError('Unable to reach server');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <div className="mb-6 flex justify-center">
          <BrandLogo subtitle="Create Your Account" />
        </div>
        {nextPath === '/checkout' ? (
          <div className="mb-4 rounded-lg border border-gold-400 bg-gold-50 p-3 text-xs text-navy-900">
            Create an account to place your order and get live WhatsApp &amp; SMS order updates.
          </div>
        ) : null}
        {error ? (
          <div className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
        ) : null}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearField('fullName');
              }}
              onBlur={() => validateField('fullName')}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${
                fieldErrors.fullName ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
              }`}
            />
            {fieldErrors.fullName ? (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.fullName}</p>
            ) : null}
          </div>
          <div>
            <input
              type="email"
              required
              placeholder="Email Address"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearField('email');
              }}
              onBlur={() => validateField('email')}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${
                fieldErrors.email ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
              }`}
            />
            {fieldErrors.email ? (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.email}</p>
            ) : null}
          </div>
          <div>
            <input
              type="tel"
              inputMode="tel"
              maxLength={13}
              required
              placeholder="10-digit Indian Mobile Number (e.g. 9876543210)"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                clearField('phone');
              }}
              onBlur={() => validateField('phone')}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${
                fieldErrors.phone ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
              }`}
            />
            {fieldErrors.phone ? (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.phone}</p>
            ) : null}
          </div>
          <div>
            <input
              type="password"
              required
              placeholder="Password (8+ chars, 1 uppercase, 1 number)"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearField('password');
              }}
              onBlur={() => validateField('password')}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${
                fieldErrors.password ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
              }`}
            />
            {fieldErrors.password ? (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.password}</p>
            ) : null}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <button
              type="button"
              onClick={() => setIncludeAddress((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-bold text-navy-900"
            >
              <span>Save Default Delivery Address (Optional)</span>
              <span className="text-gold-700">{includeAddress ? 'Hide ▴' : '+ Add ▾'}</span>
            </button>
            {includeAddress ? (
              <div className="mt-3 space-y-2.5">
                <WebAddressTypeChips value={addressLabel} onChange={setAddressLabel} />
                <WebAddressLocationPicker
                  currentLine1={addressLine1}
                  currentLine2={addressLine2}
                  currentCity={city}
                  currentPincode={pincode}
                  onApplyAddress={(resolved) => {
                    if (resolved.line1) setAddressLine1(resolved.line1);
                    if (resolved.line2) setAddressLine2(resolved.line2);
                    if (resolved.city) setCity(resolved.city);
                    if (resolved.pincode) setPincode(resolved.pincode);
                    if (resolved.stateCode) setStateCode(resolved.stateCode);
                  }}
                />
                <input
                  type="text"
                  placeholder="House / Flat / Shop / Building No. *"
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Street, Colony & Nearby Landmark (Optional)"
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="City *"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="Pincode *"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <select
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
          >
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
          <p className="text-center text-[11px] leading-relaxed text-slate-500">
            By creating an account, you agree to our{' '}
            <Link href="/terms" className="font-semibold text-navy-900 underline hover:text-gold-600">
              Terms &amp; Conditions
            </Link>{' '}
            and{' '}
            <Link href="/privacy-policy" className="font-semibold text-navy-900 underline hover:text-gold-600">
              Privacy Policy
            </Link>
            . Need help? View{' '}
            <Link href="/grievance-redressal" className="font-semibold text-navy-900 underline hover:text-gold-600">
              Grievance Redressal
            </Link>
            .
          </p>
        </form>
        <div className="mt-4 text-center text-xs">
          Already have an account?{' '}
          <Link
            href={
              nextPath !== '/account' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'
            }
            className="font-semibold text-gold-600 hover:underline"
          >
            Sign in
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function CustomerRegisterPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center p-8 text-sm text-slate-500">Loading registration...</main>}>
      <CustomerRegisterForm />
    </Suspense>
  );
}
