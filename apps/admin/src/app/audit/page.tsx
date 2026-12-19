'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@gso/ui';
import { PaginationBar } from '../../components/PaginationBar';
import { apiFetch } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor: { fullName: string; email: string | null } | null;
  branch: { code: string; name: string } | null;
}

export default function AuditLogPage() {
  const user = useAdminAuthStore((s) => s.user);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setError(null);
    apiFetch<AuditEntry[]>(`/audit-logs?page=${page}&limit=${pageSize}`).then((res) => {
      if (!res.success) {
        setError(res.error?.message ?? 'Unable to load audit logs');
        return;
      }
      setLogs(res.data ?? []);
      setTotal(res.meta?.total ?? (res.data?.length ?? 0));
      setTotalPages(Math.max(1, res.meta?.totalPages ?? 1));
    });
  }, [user, page, pageSize]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Security & Audit Logs" />
        <Link href="/" className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline">
          ← Dashboard
        </Link>
      </header>

      {error ? (
        <div className="mt-6 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
      ) : null}

      <div className="mt-6 overflow-x-auto rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="py-2">Timestamp</th>
              <th className="py-2">Actor</th>
              <th className="py-2">Action</th>
              <th className="py-2">Entity</th>
              <th className="py-2">Branch</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-sm text-slate-500">
                  No audit entries found.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 text-xs text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5">{log.actor?.fullName ?? 'System'}</td>
                  <td className="py-2.5 font-mono text-xs font-semibold text-slate-800">{log.action}</td>
                  <td className="py-2.5 text-xs text-slate-600">
                    {log.entityType} ({log.entityId.slice(0, 8)}…)
                  </td>
                  <td className="py-2.5 text-xs text-slate-600">{log.branch?.code ?? 'GLOBAL'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          itemLabel="audit logs"
          pageSizeOptions={[10, 20, 50]}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPage(1);
          }}
        />
      </div>
    </main>
  );
}
