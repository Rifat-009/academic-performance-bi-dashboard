import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  Bookmark,
  ChevronDown,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { CleanRow, FilterState, SavedBookmark } from '../types/analytics';

interface SlicerBarProps {
  rows: CleanRow[];
  slicerColumns: string[];
  filters: FilterState;
  onUpdateSlicer: (column: string, values: string[]) => void;
  onClearCrossFilter: () => void;
  onResetAll: () => void;
  filteredCount: number;
  totalCount: number;
  bookmarks: SavedBookmark[];
  onSaveBookmark: (name: string) => void;
  onApplyBookmark: (bookmark: SavedBookmark) => void;
  onDeleteBookmark: (id: string) => void;
  showDataLabels: boolean;
  onToggleDataLabels: () => void;
}

interface DropdownSlicerProps {
  column: string;
  options: Array<{ value: string; count: number }>;
  selected: string[];
  onChange: (values: string[]) => void;
}

const DropdownSlicer: React.FC<DropdownSlicerProps> = ({
  column,
  options,
  selected,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.value.toLowerCase().includes(q));
  }, [options, query]);

  const toggleVal = (val: string) => {
    if (selected.includes(val)) {
      onChange(selected.filter((v) => v !== val));
    } else {
      onChange([...selected, val]);
    }
  };

  const summaryText =
    selected.length === 0
      ? 'All'
      : selected.length === 1
      ? selected[0]
      : `${selected.length} selected`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center justify-between gap-2.5 h-9 px-3 rounded-md border text-xs transition-colors whitespace-nowrap min-w-[136px] max-w-[205px] cursor-pointer ${
          selected.length > 0
            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#142B4A] font-medium'
            : 'border-slate-200 bg-white text-[#1F2937] hover:border-slate-300'
        }`}
      >
        <span className="truncate">
          <span className="text-[#64748B] font-normal mr-1.5">{column}:</span>
          <span>{summaryText}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-40 w-60 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
          <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#142B4A] truncate">{column}</span>
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-[11px] font-medium text-[#2563EB] hover:underline whitespace-nowrap cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {options.length > 6 && (
            <div className="px-2.5 py-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5 px-2 h-7 rounded border border-slate-200 bg-[#F8FAFC]">
                <Search className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${column}...`}
                  className="w-full text-xs bg-transparent outline-none text-[#1F2937] placeholder:text-[#94A3B8]"
                />
              </div>
            </div>
          )}

          <div className="max-h-56 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-xs text-[#64748B] text-center">No matching values</div>
            ) : (
              filteredOptions.map((opt) => {
                const isChecked = selected.includes(opt.value);
                return (
                  <label
                    key={opt.value}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-[#F5F7FB] cursor-pointer text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleVal(opt.value)}
                        className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                      />
                      <span className="truncate text-[#1F2937]">{opt.value}</span>
                    </span>
                    <span className="text-[11px] text-[#64748B] font-mono tabular-nums shrink-0">
                      {opt.count.toLocaleString()}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const SlicerBar: React.FC<SlicerBarProps> = ({
  rows,
  slicerColumns,
  filters,
  onUpdateSlicer,
  onClearCrossFilter,
  onResetAll,
  filteredCount,
  totalCount,
  bookmarks,
  onSaveBookmark,
  onApplyBookmark,
  onDeleteBookmark,
  showDataLabels,
  onToggleDataLabels,
}) => {
  const [bmOpen, setBmOpen] = useState(false);
  const [bmName, setBmName] = useState('');
  const bmRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!bmOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (bmRef.current && !bmRef.current.contains(e.target as Node)) {
        setBmOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [bmOpen]);

  const slicerOptions = useMemo(() => {
    const map: Record<string, Array<{ value: string; count: number }>> = {};
    for (const col of slicerColumns) {
      const counts = new Map<string, number>();
      for (const r of rows) {
        const raw = r[col];
        const v =
          raw === null || raw === undefined || String(raw).trim() === '' ? '(Blank)' : String(raw);
        counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      map[col] = Array.from(counts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
    }
    return map;
  }, [rows, slicerColumns]);

  const activeSlicerCount = Object.values(filters.slicers).filter((arr) => arr.length > 0).length;
  const hasAnyFilter = activeSlicerCount > 0 || Boolean(filters.crossFilter);

  const handleSaveBm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = bmName.trim();
    if (!cleaned) return;
    onSaveBookmark(cleaned);
    setBmName('');
  };

  return (
    <div className="bg-white border border-slate-200/90 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print no-screenshot">
      <div className="flex flex-wrap items-center gap-2">
        {slicerColumns.length === 0 ? (
          <span className="text-xs text-[#64748B]">
            No categorical slicer columns detected in the uploaded dataset.
          </span>
        ) : (
          slicerColumns.slice(0, 5).map((col) => (
            <DropdownSlicer
              key={col}
              column={col}
              options={slicerOptions[col] ?? []}
              selected={filters.slicers[col] ?? []}
              onChange={(vals) => onUpdateSlicer(col, vals)}
            />
          ))
        )}

        {filters.crossFilter && (
          <button
            type="button"
            onClick={onClearCrossFilter}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-[#2563EB] bg-[#DBEAFE]/60 text-xs font-medium text-[#142B4A] hover:bg-[#DBEAFE] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>
              Cross-Filter:{' '}
              {filters.crossFilter.column === '__PERFORMANCE_TIER__'
                ? 'Category'
                : filters.crossFilter.column}{' '}
              = {filters.crossFilter.value}
            </span>
            <X className="w-3.5 h-3.5 text-[#142B4A]" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <span className="text-xs text-[#64748B] font-mono tabular-nums whitespace-nowrap mr-1">
          {filteredCount.toLocaleString()} / {totalCount.toLocaleString()} rows
        </span>

        {/* Data Labels Toggle */}
        <button
          type="button"
          onClick={onToggleDataLabels}
          title="Toggle numeric data labels on charts"
          className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            showDataLabels
              ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
              : 'border-slate-200 bg-white text-[#64748B] hover:text-[#142B4A]'
          }`}
        >
          <Tag className="w-3.5 h-3.5" />
          Labels {showDataLabels ? 'On' : 'Off'}
        </button>

        {/* Power BI Bookmarks Menu */}
        <div ref={bmRef} className="relative">
          <button
            type="button"
            onClick={() => setBmOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-200 bg-white text-xs font-medium text-[#1F2937] hover:border-slate-300 cursor-pointer whitespace-nowrap"
          >
            <Bookmark className="w-3.5 h-3.5 text-[#2563EB]" />
            Bookmarks{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}
          </button>

          {bmOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-40 w-72 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-100">
                <div className="text-xs font-semibold text-[#142B4A]">Saved View Bookmarks</div>
                <p className="text-[11px] text-[#64748B]">
                  Capture current page &amp; slicer selections locally
                </p>
              </div>

              <form
                onSubmit={handleSaveBm}
                className="p-2.5 border-b border-slate-100 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={bmName}
                  onChange={(e) => setBmName(e.target.value)}
                  placeholder="Bookmark name..."
                  className="flex-1 h-8 px-2.5 rounded border border-slate-200 text-xs outline-none focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  disabled={!bmName.trim()}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save
                </button>
              </form>

              <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                {bookmarks.length === 0 ? (
                  <div className="px-3.5 py-4 text-xs text-[#64748B] text-center">
                    No bookmarks saved yet.
                  </div>
                ) : (
                  bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-[#F5F7FB]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onApplyBookmark(bm);
                          setBmOpen(false);
                        }}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="text-xs font-medium text-[#142B4A] truncate">{bm.name}</div>
                        <div className="text-[11px] text-[#64748B]">
                          Page: {bm.page} · {bm.createdAt}
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete bookmark ${bm.name}`}
                        onClick={() => onDeleteBookmark(bm.id)}
                        className="p-1 text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Reset Filters Button */}
        <button
          type="button"
          onClick={onResetAll}
          disabled={!hasAnyFilter}
          className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            hasAnyFilter
              ? 'bg-[#142B4A] text-white hover:bg-[#1E3A61] cursor-pointer'
              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Filters
        </button>
      </div>
    </div>
  );
};
