'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ROLES } from '@gso/shared';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { createStaffSchema } from '@gso/validations';
import { PaginationBar } from '../../components/PaginationBar';
import { apiFetch } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface StaffMember {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  roles: Array<{
    role: { code: string; name: string };
    branch: { id: string; code: string; name: string } | null;
  }>;
}

interface BranchOption {
  id: string;
  code: string;
  name: string;
}

export default function StaffManagementPage() {
  const user = useAdminAuthStore((s) => s.user);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const totalPages = Math.max(1, Math.ceil(staff.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedStaff = useMemo(
    () => staff.slice((safePage - 1) * pageSize, safePage * pageSize),
    [staff, safePage, pageSize]
  );
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [roleCode, setRoleCode] = useState<string>(ROLES.SALES_STAFF);
  const [branchId, setBranchId] = useState<string>('');

  async function loadData() {
    setError(null);
    const [staffRes, branchRes] = await Promise.all([
      apiFetch<StaffMember[]>('/users'),
      apiFetch<BranchOption[]>('/branches'),
    ]);
    if (!staffRes.success) {
      setError(staffRes.error?.message ?? 'Unable to load staff list');
      return;
    }
    setStaff(staffRes.data ?? []);
    if (branchRes.success && branchRes.data) {
      setBranches(branchRes.data);
      if (!branchId && branchRes.data[0]) {
        setBranchId(branchRes.data[0].id);
      }
    }
  }

  useEffect(() => {
    if (user) {
      void loadData();
    }
  }, [user]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = {
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.replace(/\s+/g, '').trim(),
      password,
      roles: [
        {
          roleCode,
          branchId:
            roleCode === ROLES.OWNER || roleCode === ROLES.SUPER_ADMIN
              ? null
              : branchId || null,
        },
      ],
    };
    const parsed = createStaffSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter valid staff details.');
      return;
    }
    const res = await apiFetch('/users', {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    });
    if (!res.success) {
      setError(res.error?.message ?? 'Failed to create staff member');
      return;
    }
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    await loadData();
  }

  async function handleToggleActive(member: StaffMember) {
    const res = await apiFetch(`/users/${member.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !member.isActive }),
    });
    if (!res.success) {
      setError(res.error?.message ?? 'Update failed');
      return;
    }
    await loadData();
  }

  async function handleRevokeSessions(memberId: string) {
    const res = await apiFetch(`/users/${memberId}/revoke-sessions`, { method: 'POST' });
    if (!res.success) {
      setError(res.error?.message ?? 'Revoke failed');
      return;
    }
    await loadData();
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Staff & RBAC Management" />
        <Link href="/" className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline">
          ← Dashboard
        </Link>
      </header>

      {!user ? (
        <div className="mt-8 rounded-xl bg-white p-6 text-sm text-slate-600 shadow-sm ring-1 ring-slate-200">
          Please{' '}
          <Link href="/login" className="font-semibold text-gold-600 hover:underline">
            sign in
          </Link>{' '}
          as Owner, Super Admin, or Manager to manage staff.
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreate}
            noValidate
            className="space-y-3 rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
          >
            <h2 className="text-base font-bold text-slate-900">Add Employee</h2>
            {error ? (
              <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{error}</div>
            ) : null}
            <input
              type="text"
              required
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="10-digit Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              placeholder="Initial Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={roleCode}
              onChange={(e) => setRoleCode(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value={ROLES.MANAGER}>Manager</option>
              <option value={ROLES.SALES_STAFF}>Sales Staff</option>
              <option value={ROLES.INVENTORY_STAFF}>Inventory Staff</option>
              <option value={ROLES.PACKING_STAFF}>Packing Staff</option>
              <option value={ROLES.OWNER}>Owner</option>
            </select>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Global (All Branches)</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
            >
              Create Staff Account
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:col-span-2">
            <h2 className="mb-4 text-base font-bold text-slate-900">Staff Directory</h2>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Name</th>
                  <th className="py-2">Role &amp; Branch</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedStaff.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-sm text-slate-500">
                      No staff members found.
                    </td>
                  </tr>
                ) : (
                  pagedStaff.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3">
                        <div className="font-medium text-slate-900">{m.fullName}</div>
                        <div className="text-xs text-slate-500">{m.email ?? m.phone}</div>
                      </td>
                      <td className="py-3 text-xs text-slate-700">
                        {m.roles.map((r, idx) => (
                          <div key={idx}>
                            {r.role.name} · {r.branch ? r.branch.code : 'GLOBAL'}
                          </div>
                        ))}
                      </td>
                      <td className="py-3">
                        <StatusBadge
                          label={m.isActive ? 'Active' : 'Disabled'}
                          tone={m.isActive ? 'success' : 'danger'}
                        />
                      </td>
                      <td className="py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(m)}
                          className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                        >
                          {m.isActive ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRevokeSessions(m.id)}
                          className="rounded border border-rose-300 px-2 py-1 text-xs text-rose-700 hover:bg-rose-50"
                        >
                          Kill Sessions
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <PaginationBar
              page={safePage}
              pageSize={pageSize}
              total={staff.length}
              totalPages={totalPages}
              itemLabel="staff accounts"
              pageSizeOptions={[10, 20, 50]}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          </div>
        </div>
      )}
    </main>
  );
}
