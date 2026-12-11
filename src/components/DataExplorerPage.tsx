import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Search,
  Shield,
} from 'lucide-react';
import type { CleanRow, DatasetState, PerformanceCategory } from '../types/analytics';
import { classifyPerformance } from '../utils/datasetEngine';
import {
  exportRowsToCsv,
  exportRowsToExcel,
  getExportableColumns,
} from '../utils/exporters';

interface DataExplorerPageProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
}

const PAGE_SIZE = 50;

export const DataExplorerPage: React.FC<DataExplorerPageProps> = ({
  dataset,
  filteredRows,
}) => {
  const { config, profiles } = dataset;
  const gradeCol = config.primaryGradeColumn;

  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | PerformanceCategory>('all');
  const [maskPii, setMaskPii] = useState(true);
  const [sortCol, setSortCol] = useState<string>(gradeCol || '');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const visibleColumns = useMemo(
    () => getExportableColumns(profiles, maskPii),
    [profiles, maskPii]
  );

  const piiCount = useMemo(
    () => profiles.filter((p) => p.included && p.semanticRole === 'pii').length,
    [profiles]
  );

  const searchedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tiersOn = config.performanceTierMode !== 'none' && Boolean(gradeCol);

    return filteredRows.filter((row) => {
      if (tiersOn && tierFilter !== 'all') {
        const g = row[gradeCol];
        const tier = classifyPerformance(typeof g === 'number' ? g : null, config);
        if (tier !== tierFilter) return false;
      }
      if (!q) return true;
      for (const col of visibleColumns) {
        const val = row[col];
        if (val !== null && val !== undefined && String(val).toLowerCase().includes(q)) {
          return true;
        }
      }
      return false;
    });
  }, [filteredRows, searchQuery, tierFilter, visibleColumns, config, gradeCol]);

  const sortedRows = useMemo(() => {
    if (!sortCol) return searchedRows;
    return [...searchedRows].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [searchedRows, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sortedRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  const tiersEnabled = config.performanceTierMode !== 'none' && Boolean(gradeCol);

  return (
    <div className="space-y-5">
      {/* Header & Direct Export Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
            RECORD EXPLORER &amp; CLEANED DATA EXPORT
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Search, sort, and export filtered records from {dataset.fileName} directly to Excel or
            CSV
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={sortedRows.length === 0}
            onClick={() =>
              exportRowsToCsv(sortedRows, visibleColumns, `${dataset.fileName}_Filtered`)
            }
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#64748B]" />
            Export CSV
          </button>

          <button
            type="button"
            disabled={sortedRows.length === 0}
            onClick={() =>
              exportRowsToExcel(sortedRows, visibleColumns, `${dataset.fileName}_Filtered`)
            }
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0D625B] cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Search, Tier Filter, and PII Protection Bar */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="flex items-center gap-2 h-9 px-3 rounded-md border border-slate-200 bg-[#F8FAFC] focus-within:border-[#2563EB] focus-within:bg-white w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search any visible column..."
              className="w-full text-xs bg-transparent outline-none text-[#1F2937] placeholder:text-[#94A3B8]"
            />
          </div>

          {tiersEnabled && (
            <div className="flex items-center gap-1 p-0.5 bg-[#F5F7FB] rounded-md">
              {(
                [
                  { id: 'all', label: 'All Tiers' },
                  { id: 'High Performance', label: 'High' },
                  { id: 'Moderate Performance', label: 'Moderate' },
                  { id: 'Low Performance', label: 'Low' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTierFilter(opt.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    tierFilter === opt.id
                      ? 'bg-white text-[#142B4A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#142B4A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {piiCount > 0 && (
            <label className="inline-flex items-center gap-2 text-xs text-[#1F2937] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={maskPii}
                onChange={(e) => setMaskPii(e.target.checked)}
                className="rounded border-slate-300 text-[#0F766E]"
              />
              <Shield className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Mask PII ({piiCount})</span>
            </label>
          )}
          <span className="text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
            {sortedRows.length.toLocaleString()} matching rows
          </span>
        </div>
      </div>

      {/* High-Density Sortable Data Table */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-medium">
                <th className="py-2.5 px-3 w-12 text-right font-mono">#</th>
                {visibleColumns.map((col) => {
                  const isSorted = sortCol === col;
                  return (
                    <th key={col} className="py-2.5 px-3.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort(col)}
                        className="inline-flex items-center gap-1 hover:text-[#142B4A] cursor-pointer font-medium"
                      >
                        <span className={col === gradeCol ? 'text-[#2563EB] font-semibold' : ''}>
                          {col}
                        </span>
                        {isSorted &&
                          (sortDir === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-[#2563EB]" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-[#2563EB]" />
                          ))}
                      </button>
                    </th>
                  );
                })}
                {tiersEnabled && <th className="py-2.5 px-3.5 whitespace-nowrap">Category</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length + (tiersEnabled ? 2 : 1)}
                    className="py-10 text-center text-[#64748B]"
                  >
                    No records match your active filters and search query.
                  </td>
                </tr>
              ) : (
                pageRows.map((row, idx) => {
                  const rowNum = (safePage - 1) * PAGE_SIZE + idx + 1;
                  const g = gradeCol ? row[gradeCol] : null;
                  const tier = tiersEnabled
                    ? classifyPerformance(typeof g === 'number' ? g : null, config)
                    : null;
                  const tierColor =
                    tier === 'High Performance'
                      ? 'text-[#0F766E]'
                      : tier === 'Low Performance'
                      ? 'text-[#DC2626]'
                      : 'text-[#2563EB]';

                  return (
                    <tr key={rowNum} className="hover:bg-[#F5F7FB]/80 transition-colors">
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#94A3B8]">
                        {rowNum}
                      </td>
                      {visibleColumns.map((col) => {
                        const val = row[col];
                        const isNum = typeof val === 'number';
                        return (
                          <td
                            key={col}
                            className={`py-2 px-3.5 whitespace-nowrap max-w-[200px] truncate ${
                              col === gradeCol
                                ? 'font-mono tabular-nums font-semibold text-[#142B4A]'
                                : isNum
                                ? 'font-mono tabular-nums text-[#1F2937]'
                                : 'text-[#1F2937]'
                            }`}
                          >
                            {val === null || val === undefined ? (
                              <span className="text-[#94A3B8] italic">null</span>
                            ) : (
                              String(val)
                            )}
                          </td>
                        );
                      })}
                      {tiersEnabled && (
                        <td className={`py-2 px-3.5 whitespace-nowrap font-medium ${tierColor}`}>
                          {tier ?? '—'}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#64748B]">
          <span className="font-mono tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded border border-slate-200 bg-white text-[#142B4A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded border border-slate-200 bg-white text-[#142B4A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
