'use client';

import { useEffect, useMemo, useState } from 'react';
import type { HoverCategoryItem } from './CategoryHoverDropdown';

interface WebCategoryPickerProps {
  categories: HoverCategoryItem[];
  value: string;
  onChange: (categoryId: string) => void;
}

const OCCASION_DESCRIPTION = 'Occasion-Based Collection';

export function WebCategoryPicker({
  categories,
  value,
  onChange,
}: WebCategoryPickerProps) {
  const [open, setOpen] = useState(false);
  const [catQuery, setCatQuery] = useState('');
  const [activeRailKey, setActiveRailKey] = useState<string>('ALL');

  const topCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.parentId && c.slug !== 'test')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [categories],
  );

  const mainDepartments = useMemo(
    () => topCategories.filter((c) => c.description !== OCCASION_DESCRIPTION),
    [topCategories],
  );

  const occasionCollections = useMemo(
    () => topCategories.filter((c) => c.description === OCCASION_DESCRIPTION),
    [topCategories],
  );

  const childrenMap = useMemo(() => {
    const map = new Map<string, HoverCategoryItem[]>();
    for (const c of categories) {
      if (c.parentId) {
        const list = map.get(c.parentId) ?? [];
        list.push(c);
        map.set(c.parentId, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return map;
  }, [categories]);

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const selectedCategory = value ? (categoryById.get(value) ?? null) : null;
  const selectedParent = selectedCategory?.parentId
    ? (categoryById.get(selectedCategory.parentId) ?? null)
    : null;

  const activeParentId =
    selectedCategory?.parentId ??
    (topCategories.some((c) => c.id === value) ? value : '');

  const activeSubcategories = activeParentId ? (childrenMap.get(activeParentId) ?? []) : [];

  useEffect(() => {
    if (!open) return;
    if (selectedCategory) {
      if (selectedCategory.description === OCCASION_DESCRIPTION) {
        setActiveRailKey('OCCASIONS');
      } else if (selectedParent) {
        setActiveRailKey(selectedParent.id);
      } else {
        setActiveRailKey(selectedCategory.id);
      }
    } else if (mainDepartments[0]) {
      setActiveRailKey(mainDepartments[0].id);
    } else {
      setActiveRailKey('OCCASIONS');
    }
  }, [open, selectedCategory, selectedParent, mainDepartments]);

  const searchMatches = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return [];
    return categories
      .filter((c) => c.slug !== 'test' && c.name.toLowerCase().includes(q))
      .map((c) => ({
        category: c,
        parent: c.parentId ? (categoryById.get(c.parentId) ?? null) : null,
      }))
      .slice(0, 40);
  }, [categories, catQuery, categoryById]);

  const focusedDepartment =
    mainDepartments.find((d) => d.id === activeRailKey) ?? mainDepartments[0] ?? null;
  const focusedSubs = focusedDepartment ? (childrenMap.get(focusedDepartment.id) ?? []) : [];

  function choose(categoryId: string) {
    onChange(categoryId);
    setOpen(false);
    setCatQuery('');
  }

  const triggerLabel = selectedCategory
    ? selectedParent
      ? `${selectedParent.name} › ${selectedCategory.name}`
      : selectedCategory.name
    : 'All Categories';

  return (
    <div className="space-y-2">
      {/* Sleek Navy & Gold Category Bar (Consistent with Mobile App) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left shadow-sm transition ${
            selectedCategory
              ? 'bg-navy-900 ring-2 ring-gold-500'
              : 'bg-navy-900 ring-1 ring-gold-500/40 hover:ring-gold-400'
          }`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold-500 text-xs font-black text-navy-950">
            ⊞
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-gold-400">
              Category
            </span>
            <span className="block truncate text-xs font-bold text-white sm:text-sm">
              {triggerLabel}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-navy-800 px-2.5 py-1 text-[11px] font-extrabold text-gold-400">
            <span>{topCategories.length}</span>
            <span>▾</span>
          </span>
        </button>

        {selectedCategory ? (
          <button
            type="button"
            onClick={() => onChange('')}
            className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-xs font-bold text-navy-900 hover:bg-slate-50"
          >
            ✕ Reset
          </button>
        ) : null}
      </div>

      {/* Inline Subcategory Quick Chips when a Department is Active */}
      {activeSubcategories.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2">
          <button
            type="button"
            onClick={() => onChange(activeParentId)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
              value === activeParentId
                ? 'border-gold-500 bg-navy-900 text-gold-400'
                : 'border-slate-200 bg-white text-navy-900 hover:bg-gold-50'
            }`}
          >
            All ({activeSubcategories.length})
          </button>
          {activeSubcategories.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => onChange(sub.id)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                value === sub.id
                  ? 'border-gold-500 bg-navy-900 text-gold-400'
                  : 'border-slate-200 bg-white text-navy-900 hover:bg-gold-50'
              }`}
            >
              {sub.name}
            </button>
          ))}
        </div>
      ) : null}

      {/* Centered Searchable Category Explorer Modal */}
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-3 backdrop-blur-sm sm:p-5"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-gold-500 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 bg-navy-900 px-5 py-3.5 text-white">
              <div>
                <h3 className="text-base font-extrabold">Browse All Gift Categories</h3>
                <p className="text-xs text-gold-400">
                  Pick a department, occasion, or search across {categories.length} categories
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-navy-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-700"
              >
                ✕ Close
              </button>
            </div>

            <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
              <input
                type="search"
                autoFocus
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
                placeholder="Search birthday, wedding, resin, watches, corporate..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-navy-900 focus:border-gold-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => choose('')}
                className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  value === ''
                    ? 'bg-gold-500 text-navy-950'
                    : 'border border-slate-300 bg-white text-navy-900 hover:bg-gold-50'
                }`}
              >
                Show All Gifts
              </button>
            </div>

            {catQuery.trim() ? (
              <div className="flex-1 overflow-y-auto p-4">
                {searchMatches.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    No categories matched &ldquo;{catQuery.trim()}&rdquo;.
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {searchMatches.map(({ category, parent }) => {
                      const active = value === category.id;
                      return (
                        <button
                          key={category.id}
                          type="button"
                          onClick={() => choose(category.id)}
                          className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                            active
                              ? 'border-gold-500 bg-navy-900 text-white'
                              : 'border-slate-200 bg-white text-navy-900 hover:border-gold-400 hover:bg-gold-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold">{category.name}</div>
                            {parent ? (
                              <div
                                className={`truncate text-[11px] ${
                                  active ? 'text-gold-300' : 'text-slate-500'
                                }`}
                              >
                                in {parent.name}
                              </div>
                            ) : null}
                          </div>
                          <span className="text-xs font-bold text-gold-600">Select →</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 grid-cols-12 overflow-hidden">
                {/* Left Department Rail */}
                <div className="col-span-5 overflow-y-auto border-r border-slate-100 bg-slate-50/80 p-2 sm:col-span-4">
                  <button
                    type="button"
                    onClick={() => setActiveRailKey('OCCASIONS')}
                    className={`mb-2 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-extrabold transition ${
                      activeRailKey === 'OCCASIONS'
                        ? 'bg-navy-900 text-gold-400 shadow-sm'
                        : 'bg-gold-50 text-navy-900 hover:bg-gold-100'
                    }`}
                  >
                    <span>✨ Occasion Gifts</span>
                    <span className="text-[10px] opacity-80">{occasionCollections.length}</span>
                  </button>

                  <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Departments
                  </div>
                  <div className="space-y-1">
                    {mainDepartments.map((dept) => {
                      const active = activeRailKey === dept.id;
                      const subLen = childrenMap.get(dept.id)?.length ?? 0;
                      return (
                        <button
                          key={dept.id}
                          type="button"
                          onClick={() => setActiveRailKey(dept.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                            active
                              ? 'bg-navy-900 text-gold-400 shadow-sm'
                              : 'text-navy-900 hover:bg-white'
                          }`}
                        >
                          <span className="truncate">{dept.name}</span>
                          {subLen > 0 ? (
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                active
                                  ? 'bg-gold-500 text-navy-950'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {subLen}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Subcategory / Occasion Grid */}
                <div className="col-span-7 overflow-y-auto p-4 sm:col-span-8">
                  {activeRailKey === 'OCCASIONS' ? (
                    <div className="space-y-3">
                      <div>
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-gold-600">
                          Curated Collections
                        </div>
                        <h4 className="text-sm font-extrabold text-navy-900">
                          Shop by Occasion &amp; Recipient
                        </h4>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {occasionCollections.map((occ) => {
                          const isPicked = value === occ.id;
                          return (
                            <button
                              key={occ.id}
                              type="button"
                              onClick={() => choose(occ.id)}
                              className={`rounded-xl border p-3 text-left text-xs font-bold transition ${
                                isPicked
                                  ? 'border-gold-500 bg-navy-900 text-gold-400'
                                  : 'border-slate-200 bg-white text-navy-900 hover:border-gold-400 hover:bg-gold-50'
                              }`}
                            >
                              {occ.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : focusedDepartment ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-gold-600">
                            Department
                          </div>
                          <h4 className="text-base font-extrabold text-navy-900">
                            {focusedDepartment.name}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => choose(focusedDepartment.id)}
                          className="rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800"
                        >
                          View All ({focusedSubs.length || 1}) →
                        </button>
                      </div>

                      {focusedSubs.length > 0 ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {focusedSubs.map((sub) => {
                            const isPicked = value === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => choose(sub.id)}
                                className={`rounded-xl border p-3 text-left text-xs font-semibold transition ${
                                  isPicked
                                    ? 'border-gold-500 bg-navy-900 font-bold text-gold-400'
                                    : 'border-slate-200 bg-slate-50/70 text-navy-900 hover:border-gold-400 hover:bg-gold-50'
                                }`}
                              >
                                {sub.name}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Tap &ldquo;View All&rdquo; above to filter gifts in {focusedDepartment.name}.
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
