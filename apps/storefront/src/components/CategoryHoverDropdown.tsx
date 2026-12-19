'use client';

import { useEffect, useRef, useState } from 'react';

export interface HoverCategoryItem {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  description?: string | null;
  parent?: { id: string; name: string; slug: string } | null;
}

interface CategoryHoverDropdownProps {
  categories: HoverCategoryItem[];
  value: string;
  onChange: (categoryId: string) => void;
}

export function CategoryHoverDropdown({
  categories,
  value,
  onChange,
}: CategoryHoverDropdownProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hoveredParentId, setHoveredParentId] = useState<string | null>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const topLevel = categories.filter((c) => !c.parentId && c.slug !== 'test');
  const mainDepartments = topLevel.filter((c) => c.description !== 'Occasion-Based Collection');
  const occasions = topLevel.filter((c) => c.description === 'Occasion-Based Collection');

  const childrenMap = new Map<string, HoverCategoryItem[]>();
  for (const c of categories) {
    if (c.parentId) {
      const list = childrenMap.get(c.parentId) ?? [];
      list.push(c);
      childrenMap.set(c.parentId, list);
    }
  }

  const selectedCat = categories.find((c) => c.id === value);
  const selectedLabel = selectedCat
    ? selectedCat.parent
      ? `${selectedCat.parent.name} › ${selectedCat.name}`
      : selectedCat.name
    : 'All Categories';

  const activeHoverParent =
    topLevel.find((c) => c.id === hoveredParentId) ??
    (selectedCat?.parentId
      ? topLevel.find((c) => c.id === selectedCat.parentId)
      : selectedCat && (childrenMap.get(selectedCat.id)?.length ?? 0) > 0
        ? selectedCat
        : mainDepartments.find((c) => (childrenMap.get(c.id)?.length ?? 0) > 0)) ??
    null;

  const activeSubcategories = activeHoverParent
    ? (childrenMap.get(activeHoverParent.id) ?? [])
    : [];

  function selectCategory(id: string) {
    onChange(id);
    setOpen(false);
  }

  function supportsHover() {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full sm:w-auto"
      onMouseLeave={() => {
        if (supportsHover()) setOpen(false);
      }}
    >
      <button
        type="button"
        onMouseEnter={() => {
          if (supportsHover()) setOpen(true);
        }}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-left text-sm font-medium text-navy-900 shadow-sm transition hover:border-gold-500 sm:min-w-[230px]"
      >
        <span className="truncate">{selectedLabel}</span>
        <span className="text-xs text-slate-500">{open ? '▲' : '▼'}</span>
      </button>

      {open ? (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-2xl border border-gold-400/50 bg-white shadow-xl sm:left-auto sm:right-0 sm:w-[600px] md:w-[640px]">
          {/* Mobile Accordion View (< sm) */}
          <div className="max-h-[70vh] overflow-y-auto bg-slate-50/60 p-2.5 sm:hidden">
            <button
              type="button"
              onClick={() => selectCategory('')}
              className={`mb-1.5 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold transition ${
                value === ''
                  ? 'bg-navy-900 text-gold-400'
                  : 'bg-white text-navy-900 ring-1 ring-slate-200 hover:bg-gold-50'
              }`}
            >
              <span>All Categories</span>
            </button>

            <div className="px-1.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Main Categories (Tap to Expand)
            </div>
            <div className="space-y-1">
              {mainDepartments.map((cat) => {
                const subs = childrenMap.get(cat.id) ?? [];
                const isExpanded = hoveredParentId === cat.id;
                const isSelected = value === cat.id || subs.some((s) => s.id === value);
                return (
                  <div
                    key={cat.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (subs.length > 0) {
                          setHoveredParentId((prev) => (prev === cat.id ? null : cat.id));
                        } else {
                          selectCategory(cat.id);
                        }
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold transition ${
                        isSelected
                          ? 'bg-navy-900 text-gold-400'
                          : isExpanded
                            ? 'bg-gold-100 text-navy-900'
                            : 'text-navy-900 hover:bg-gold-50'
                      }`}
                    >
                      <span className="truncate">{cat.name}</span>
                      {subs.length > 0 ? (
                        <span className="shrink-0 text-[11px] font-bold">
                          {isExpanded ? '▾' : '▸'}
                        </span>
                      ) : null}
                    </button>

                    {isExpanded && subs.length > 0 ? (
                      <div className="border-t border-slate-100 bg-slate-50 p-2">
                        <button
                          type="button"
                          onClick={() => selectCategory(cat.id)}
                          className="mb-2 w-full rounded-lg bg-navy-900 px-3 py-1.5 text-left text-[11px] font-bold text-gold-400"
                        >
                          View All in {cat.name} →
                        </button>
                        <div className="grid grid-cols-2 gap-1.5">
                          {subs.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => selectCategory(sub.id)}
                              className={`rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition ${
                                value === sub.id
                                  ? 'border-gold-500 bg-navy-900 font-bold text-gold-400'
                                  : 'border-slate-200 bg-white text-navy-900 hover:border-gold-400 hover:bg-gold-50'
                              }`}
                            >
                              {sub.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {occasions.length > 0 ? (
              <>
                <div className="px-1.5 pb-1 pt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Occasion Collections
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {occasions.map((occ) => (
                    <button
                      key={occ.id}
                      type="button"
                      onClick={() => selectCategory(occ.id)}
                      className={`rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition ${
                        value === occ.id
                          ? 'border-gold-500 bg-navy-900 font-bold text-gold-400'
                          : 'border-slate-200 bg-white text-navy-900 hover:bg-gold-50'
                      }`}
                    >
                      {occ.name}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </div>

          {/* Desktop 2-Column Hover Flyout (>= sm) */}
          <div className="hidden sm:flex sm:flex-row">
            {/* Left Panel: Top-Level Categories */}
            <div className="max-h-96 w-64 overflow-y-auto border-r border-slate-100 bg-slate-50/70 p-2">
              <button
                type="button"
                onMouseEnter={() => setHoveredParentId(null)}
                onClick={() => selectCategory('')}
                className={`mb-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold transition ${
                  value === ''
                    ? 'bg-navy-900 text-gold-400'
                    : 'text-navy-900 hover:bg-gold-50'
                }`}
              >
                <span>All Categories</span>
              </button>

              <div className="px-2 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Main Categories (Hover for Subcategories)
              </div>
              {mainDepartments.map((cat) => {
                const subsCount = childrenMap.get(cat.id)?.length ?? 0;
                const isSelected = value === cat.id;
                const isHovered = activeHoverParent?.id === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onMouseEnter={() => setHoveredParentId(cat.id)}
                    onFocus={() => setHoveredParentId(cat.id)}
                    onClick={() => selectCategory(cat.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-navy-900 text-gold-400'
                        : isHovered
                          ? 'bg-gold-100 text-navy-900'
                          : 'text-navy-900 hover:bg-gold-50'
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    {subsCount > 0 ? (
                      <span className="shrink-0 text-[11px] font-bold opacity-75">›</span>
                    ) : null}
                  </button>
                );
              })}

              {occasions.length > 0 ? (
                <>
                  <div className="px-2 pb-1 pt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Occasion Collections
                  </div>
                  {occasions.map((occ) => (
                    <button
                      key={occ.id}
                      type="button"
                      onMouseEnter={() => setHoveredParentId(occ.id)}
                      onClick={() => selectCategory(occ.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs font-medium transition ${
                        value === occ.id
                          ? 'bg-navy-900 text-gold-400'
                          : 'text-navy-900 hover:bg-gold-50'
                      }`}
                    >
                      <span className="truncate">{occ.name}</span>
                    </button>
                  ))}
                </>
              ) : null}
            </div>

            {/* Right Panel: Subcategories for Hovered Parent */}
            <div className="max-h-96 flex-1 overflow-y-auto p-4">
              {activeHoverParent ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gold-600">
                        Subcategories
                      </div>
                      <h3 className="text-sm font-bold text-navy-900">{activeHoverParent.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectCategory(activeHoverParent.id)}
                      className="rounded-lg bg-navy-900 px-3 py-1 text-[11px] font-bold text-gold-400 hover:bg-navy-800"
                    >
                      View All in {activeHoverParent.name} →
                    </button>
                  </div>

                  {activeSubcategories.length > 0 ? (
                    <div className="mt-3 grid grid-cols-2 gap-1.5">
                      {activeSubcategories.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => selectCategory(sub.id)}
                          className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                            value === sub.id
                              ? 'border-gold-500 bg-navy-900 font-bold text-gold-400'
                              : 'border-slate-200 bg-white text-navy-900 hover:border-gold-400 hover:bg-gold-50'
                          }`}
                        >
                          {sub.name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 text-xs text-slate-500">
                      Click &ldquo;View All&rdquo; above to browse items in {activeHoverParent.name}.
                    </p>
                  )}
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                  Hover over a main category to view its subcategories.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
