'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { PORTALS } from '@gso/shared';
import { BrandLogo } from '@gso/ui';
import { type CustomerUser, useCustomerAuthStore } from '../../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

function sanitizeNextPath(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }
  return '/';
}

function CustomerLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const setSession = useCustomerAuthStore((s) => s.setSession);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ identifier, password, portal: PORTALS.STOREFRONT }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { accessToken: string; user: CustomerUser };
        error?: { message: string };
      };
      if (!json.success || !json.data) {
        setError(json.error?.message ?? 'Login failed');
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
          <BrandLogo subtitle="Customer Sign In" />
        </div>
        {nextPath === '/checkout' ? (
          <div className="mb-4 rounded-lg border border-gold-400 bg-gold-50 p-3 text-xs text-navy-900">
            Sign in to complete your order and receive WhatsApp &amp; SMS tracking updates.
          </div>
        ) : null}
        {error ? (
          <div className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
        ) : null}
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            required
            placeholder="Email or Mobile Number"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <div className="mt-4 flex justify-between text-xs">
          <Link href="/forgot-password" className="text-slate-600 hover:underline">
            Forgot password?
          </Link>
          <Link
            href={
              nextPath !== '/account'
                ? `/register?next=${encodeURIComponent(nextPath)}`
                : '/register'
            }
            className="font-semibold text-gold-600 hover:underline"
          >
            Create an account
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function CustomerLoginPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center p-8 text-sm text-slate-500">Loading sign in...</main>}>
      <CustomerLoginForm />
    </Suspense>
  );
}
