'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@gso/ui';
import { apiFetch } from '../../lib/api';

export default function AdminForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await apiFetch('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    if (!res.success) {
      setError(res.error?.message ?? 'Request failed');
      return;
    }
    setSubmitted(true);
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <div className="mb-6 flex justify-center">
          <BrandLogo subtitle="Password Recovery" />
        </div>
        {submitted ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-slate-700">
              If an account exists for <strong>{email}</strong>, password reset instructions have been issued.
            </p>
            <Link href="/login" className="inline-block text-sm font-semibold text-gold-600 hover:underline">
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <h1 className="text-center text-xl font-bold text-slate-900">Reset Staff Password</h1>
            {error ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </div>
            ) : null}
            <div>
              <label className="block text-sm font-medium text-slate-700">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
            >
              Send Reset Link
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
