'use client';

import React from 'react';

export interface PaginationBarProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  itemLabel?: string;
  pageSizeOptions?: number[];
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
}

export function PaginationBar({
  page,
  pageSize,
  total,
  totalPages,
  itemLabel = 'items',
  pageSizeOptions = [10, 20, 50],
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  const safeTotalPages = Math.max(1, totalPages || 1);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = total === 0 ? 0 : Math.min(total, safePage * pageSize);

  const pageNumbers: Array<number | 'ellipsis'> = [];
  for (let p = 1; p <= safeTotalPages; p += 1) {
    if (p === 1 || p === safeTotalPages || Math.abs(p - safePage) <= 1) {
      pageNumbers.push(p);
    } else if (pageNumbers[pageNumbers.length - 1] !== 'ellipsis') {
      pageNumbers.push('ellipsis');
    }
  }

  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span>
          Showing <strong className="text-navy-900">{start}–{end}</strong> of{' '}
          <strong className="text-navy-900">{total}</strong> {itemLabel}
        </span>

        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-navy-900 focus:border-navy-900 focus:outline-none"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-navy-900 transition hover:border-navy-900 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          ← Prev
        </button>

        {pageNumbers.map((entry, idx) =>
          entry === 'ellipsis' ? (
            <span key={`ellipsis-${idx}`} className="px-1.5 text-xs text-slate-400">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              className={
                entry === safePage
                  ? 'rounded-md bg-navy-900 px-2.5 py-1 text-xs font-semibold text-gold-400 shadow-sm'
                  : 'rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-navy-900 transition hover:border-navy-900 hover:bg-slate-50'
              }
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= safeTotalPages}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-navy-900 transition hover:border-navy-900 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next →
        </button>
      </div>
    </div>
  );
}
