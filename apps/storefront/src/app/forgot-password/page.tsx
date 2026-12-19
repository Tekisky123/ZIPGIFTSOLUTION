'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@gso/ui';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export default function CustomerForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await fetch(`${API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    setDone(true);
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <div className="mb-6 flex justify-center">
          <BrandLogo subtitle="Password Recovery" />
        </div>
        {done ? (
          <div className="space-y-4 text-center text-sm text-slate-700">
            <p>If an account exists for {email}, reset instructions have been sent.</p>
            <Link href="/login" className="font-semibold text-gold-600 hover:underline">
              Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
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
              className="w-full rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
            >
              Request Reset
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
