'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BrandLogo } from '@gso/ui';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') ?? '';
  const initialCode = searchParams.get('code') ?? searchParams.get('token') ?? '';

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState(initialCode);
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'verify' | 'done'>(
    initialEmail && initialCode ? 'verify' : 'request',
  );
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
    if (initialCode) {
      setCode(initialCode);
      setStep('verify');
    }
  }, [initialEmail, initialCode]);

  async function handleRequestCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? 'Could not send reset email.');
        return;
      }
      setStep('verify');
      setMessage(
        `If an account exists for ${email.trim().toLowerCase()}, a 6-digit verification code has been emailed.`,
      );
    } catch {
      setError('Could not connect to server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          token: code.trim(),
          newPassword,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? 'Invalid or expired reset code.');
        return;
      }
      setStep('done');
    } catch {
      setError('Could not connect to server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
      <div className="mb-6 flex justify-center">
        <BrandLogo subtitle="Password Recovery" />
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
          {message}
        </div>
      ) : null}

      {step === 'done' ? (
        <div className="space-y-4 text-center text-sm text-slate-700">
          <p className="font-semibold text-emerald-700">
            Your password has been reset successfully.
          </p>
          <Link href="/login" className="inline-block font-semibold text-gold-600 hover:underline">
            Sign In with New Password →
          </Link>
        </div>
      ) : step === 'verify' ? (
        <form onSubmit={handleResetPassword} className="space-y-3.5">
          <input
            type="email"
            required
            placeholder="Registered email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="6-digit verification code from email"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New password (min 8 chars, 1 uppercase, 1 number)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800 disabled:opacity-60"
          >
            {loading ? 'Resetting...' : 'Verify Code & Reset Password →'}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep('request');
              setError(null);
            }}
            className="w-full text-center text-xs font-semibold text-slate-600 hover:text-navy-900"
          >
            Send a new verification code
          </button>
        </form>
      ) : (
        <form onSubmit={handleRequestCode} className="space-y-4">
          <input
            type="email"
            required
            placeholder="Enter your registered email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800 disabled:opacity-60"
          >
            {loading ? 'Sending Email...' : 'Send Reset Code to Email →'}
          </button>
        </form>
      )}
    </div>
  );
}

export default function CustomerForgotPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <Suspense
        fallback={
          <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
            Loading password recovery...
          </div>
        }
      >
        <ForgotPasswordForm />
      </Suspense>
    </main>
  );
}
