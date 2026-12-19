'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PORTALS } from '@gso/shared';
import { type PosUser, usePosAuthStore } from '../../stores/pos-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export default function PosLoginPage() {
  const router = useRouter();
  const setSession = usePosAuthStore((s) => s.setSession);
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
        body: JSON.stringify({
          identifier,
          password,
          portal: PORTALS.POS,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { accessToken: string; user: PosUser };
        error?: { message: string };
      };
      if (!json.success || !json.data) {
        setError(json.error?.message ?? 'POS sign-in failed');
        return;
      }
      setSession(json.data.accessToken, json.data.user);
      router.push('/');
    } catch {
      setError('Cannot connect to API server');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-gold-500/35 bg-navy-900 p-8 shadow-xl">
        <h1 className="text-center text-2xl font-bold text-white">POS Cashier Sign In</h1>
        <p className="mt-1 text-center text-xs text-gold-400">
          pos.giftsolutiononline.com · Counter Terminal Access
        </p>

        {error ? (
          <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-sm text-rose-200">
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300">Staff Email or Phone</label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="mt-1 w-full rounded-xl border border-navy-700 bg-navy-950 px-4 py-3 text-base text-white focus:border-gold-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-navy-700 bg-navy-950 px-4 py-3 text-base text-white focus:border-gold-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gold-500 px-4 py-3.5 text-base font-bold text-navy-950 hover:bg-gold-400 disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Unlock POS Terminal'}
          </button>
        </form>
      </div>
    </main>
  );
}
