import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Database,
  Download,
  FileSpreadsheet,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CleaningConfig, ColumnKind, DatasetState } from '../types/analytics';
import { KpiCard } from './KpiCard';
import { formatNum, formatPct } from '../utils/stats';
import { exportRowsToExcel, getExportableColumns } from '../utils/exporters';

interface DataInspectorPageProps {
  dataset: DatasetState;
  onUpdateConfig: (partial: Partial<CleaningConfig>) => void;
  onSwitchSheet: (sheetName: string) => void;
  onUploadNewFile: (file: File) => Promise<void>;
  onClearSession: () => void;
  onProceedToDashboard: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  grade: 'Academic Grade',
  previous_grade: 'Previous Grade',
  student_id: 'Student ID',
  gender: 'Gender',
  age: 'Age',
  school: 'School / Institution',
  subject: 'Subject / Course',
  period: 'Academic Period',
  study_time: 'Study Time',
  attendance: 'Attendance',
  parent_edu: 'Parental Education',
  internet: 'Internet Access',
  pii: 'PII (Protected)',
  other: 'Attribute',
};

export const DataInspectorPage: React.FC<DataInspectorPageProps> = ({
  dataset,
  onUpdateConfig,
  onSwitchSheet,
  onUploadNewFile,
  onClearSession,
  onProceedToDashboard,
}) => {
  const [previewMode, setPreviewMode] = useState<'cleaned' | 'raw'>('cleaned');

  const numericCols = dataset.profiles.filter((p) => p.kind === 'numeric' && p.included);
  const categoricalCols = dataset.profiles.filter((p) => p.kind === 'categorical' && p.included);
  const totalMissingCells = dataset.profiles.reduce((acc, p) => acc + p.missingCount, 0);

  const toggleExcluded = (col: string) => {
    const exists = dataset.config.excludedColumns.includes(col);
    const next = exists
      ? dataset.config.excludedColumns.filter((c) => c !== col)
      : [...dataset.config.excludedColumns, col];
    onUpdateConfig({ excludedColumns: next });
  };

  const setColKind = (col: string, kind: ColumnKind) => {
    onUpdateConfig({
      columnTypeOverrides: {
        ...dataset.config.columnTypeOverrides,
        [col]: kind,
      },
    });
  };

  const previewRows =
    previewMode === 'cleaned'
      ? dataset.cleanedRows.slice(0, 12)
      : dataset.rawRows.slice(0, 12);
  const previewCols =
    previewMode === 'cleaned'
      ? dataset.profiles.filter((p) => p.included).map((p) => p.name)
      : dataset.rawColumns;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <span>{dataset.fileName}</span>
            <span aria-hidden="true">·</span>
            <span>Sheet: {dataset.sheetName}</span>
            <span aria-hidden="true">·</span>
            <span>Loaded {dataset.uploadedAt}</span>
          </div>
          <h1 className="mt-1 text-xl font-bold text-[#142B4A] tracking-tight">
            Dataset Inspection &amp; Power Query Preparation
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          {dataset.availableSheets.length > 1 && (
            <select
              value={dataset.sheetName}
              onChange={(e) => onSwitchSheet(e.target.value)}
              aria-label="Select Excel worksheet"
              className="h-9 px-3 rounded-md border border-slate-200 bg-white text-xs text-[#1F2937] focus:border-[#2563EB] outline-none"
            >
              {dataset.availableSheets.map((s) => (
                <option key={s} value={s}>
                  Sheet: {s}
                </option>
              ))}
            </select>
          )}

          <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-200 bg-white text-xs font-medium text-[#1F2937] hover:bg-slate-50 cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5 text-[#64748B]" />
            Replace File
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.tsv"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) onUploadNewFile(e.target.files[0]);
              }}
            />
          </label>

          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                dataset.cleanedRows,
                getExportableColumns(dataset.profiles, false),
                `${dataset.fileName}_Cleaned`
              )
            }
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-200 bg-white text-xs font-medium text-[#0F766E] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Cleaned .xlsx
          </button>

          <button
            type="button"
            onClick={onClearSession}
            title="Clear current dataset from browser session"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-200 bg-white text-xs font-medium text-[#DC2626] hover:bg-red-50 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>

          <button
            type="button"
            onClick={onProceedToDashboard}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap"
          >
            Open Executive Dashboard
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Diagnostic KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard
          label="Original Records"
          value={dataset.report.originalRowCount.toLocaleString()}
          sublabel="Raw source unchanged"
          tone="navy"
        />
        <KpiCard
          label="Cleaned Records"
          value={dataset.report.cleanedRowCount.toLocaleString()}
          sublabel={
            dataset.report.originalRowCount - dataset.report.cleanedRowCount > 0
              ? `${(dataset.report.originalRowCount - dataset.report.cleanedRowCount).toLocaleString()} filtered in prep`
              : 'All rows retained'
          }
          tone="blue"
        />
        <KpiCard
          label="Total Columns"
          value={dataset.rawColumns.length.toLocaleString()}
          sublabel={`${numericCols.length} numeric · ${categoricalCols.length} categorical`}
          tone="navy"
        />
        <KpiCard
          label="Duplicate Rows"
          value={dataset.report.duplicatesDetected.toLocaleString()}
          sublabel={
            dataset.config.removeDuplicates ? 'Removed in Power Query' : 'Retained in model'
          }
          tone={dataset.report.duplicatesDetected > 0 ? 'warning' : 'teal'}
        />
        <KpiCard
          label="Missing Cells"
          value={totalMissingCells.toLocaleString()}
          sublabel={
            dataset.report.excludedNullGradeCount > 0
              ? `${dataset.report.excludedNullGradeCount} blank grades excluded`
              : 'Across active columns'
          }
          tone={totalMissingCells > 0 ? 'warning' : 'teal'}
        />
        <KpiCard
          label="Student Grain"
          value={
            dataset.config.studentIdColumn
              ? dataset.hasMultipleRecordsPerStudent
                ? 'Multi-Row'
                : 'Unique ID'
              : 'Record-Level'
          }
          sublabel={
            dataset.config.studentIdColumn
              ? `ID: ${dataset.config.studentIdColumn}`
              : 'Uses COUNTROWS'
          }
          tone="teal"
        />
      </div>

      {/* Modeling & Power Query Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Analytical Field Mapping */}
        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="flex items-center gap-2 mb-4">
            <Database className="w-4 h-4 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Academic Variable &amp; Grain Configuration
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1.5">
                Primary Academic Grade Field
              </label>
              <select
                value={dataset.config.primaryGradeColumn}
                onChange={(e) =>
                  onUpdateConfig({
                    primaryGradeColumn: e.target.value,
                    performanceTierMode: 'auto_scale',
                  })
                }
                className="w-full h-9 px-3 rounded-md border border-slate-200 bg-white text-xs text-[#1F2937] focus:border-[#2563EB] outline-none"
              >
                {dataset.profiles
                  .filter((p) => p.kind === 'numeric' && p.included)
                  .map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} ({formatNum(p.min, 1)} – {formatNum(p.max, 1)})
                    </option>
                  ))}
              </select>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Used as the primary KPI measure across all 5 dashboard pages.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1.5">
                Unique Student Identifier
              </label>
              <select
                value={dataset.config.studentIdColumn ?? ''}
                onChange={(e) =>
                  onUpdateConfig({
                    studentIdColumn: e.target.value ? e.target.value : null,
                  })
                }
                className="w-full h-9 px-3 rounded-md border border-slate-200 bg-white text-xs text-[#1F2937] focus:border-[#2563EB] outline-none"
              >
                <option value="">None (Count Total Records via COUNTROWS)</option>
                {dataset.profiles
                  .filter((p) => p.included)
                  .map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} ({p.uniqueCount.toLocaleString()} unique)
                    </option>
                  ))}
              </select>
              <p className="mt-1 text-[11px] text-[#64748B]">
                DISTINCTCOUNT is used only when a valid identifier column is selected.
              </p>
            </div>
          </div>

          {/* Performance Category Rule */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-medium text-[#1F2937]">
                Performance Category Thresholds
              </span>
              <span className="text-[11px] text-[#64748B]">{dataset.tierRuleDescription}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F5F7FB] rounded-md w-fit">
              {(
                [
                  { id: 'auto_scale', label: 'Scale Auto' },
                  { id: 'quartiles', label: 'Quartiles (Q1/Q3)' },
                  { id: 'custom', label: 'Custom Cutoffs' },
                  { id: 'none', label: 'Disabled' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateConfig({ performanceTierMode: opt.id })}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    dataset.config.performanceTierMode === opt.id
                      ? 'bg-white text-[#142B4A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#142B4A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {dataset.config.performanceTierMode === 'custom' && (
              <div className="mt-3 grid grid-cols-2 gap-3 max-w-sm">
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    High Performance (≥)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={dataset.config.highThreshold}
                    onChange={(e) =>
                      onUpdateConfig({ highThreshold: Number(e.target.value) || 0 })
                    }
                    className="w-full h-8 px-2.5 rounded border border-slate-200 text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Low Performance (&lt;)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={dataset.config.lowThreshold}
                    onChange={(e) =>
                      onUpdateConfig({ lowThreshold: Number(e.target.value) || 0 })
                    }
                    className="w-full h-8 px-2.5 rounded border border-slate-200 text-xs font-mono tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Power Query Preparation Steps */}
        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="flex items-center gap-2 mb-4">
            <SlidersHorizontal className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Power Query Transformation Steps (Non-Destructive)
            </h2>
          </div>

          <div className="space-y-3">
            <label className="flex items-start justify-between gap-4 py-1.5 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-[#1F2937]">
                  Trim leading/trailing whitespace &amp; normalize spaces
                </div>
                <div className="text-[11px] text-[#64748B]">
                  {dataset.report.trimmedCellCount.toLocaleString()} text cells normalized
                </div>
              </div>
              <input
                type="checkbox"
                checked={dataset.config.trimWhitespace}
                onChange={(e) => onUpdateConfig({ trimWhitespace: e.target.checked })}
                className="mt-0.5 rounded border-slate-300 text-[#2563EB]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 py-1.5 border-t border-slate-100 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-[#1F2937]">
                  Standardize categorical text casing (Title Case)
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Merges inconsistent entries like &ldquo;female&rdquo; and &ldquo;Female&rdquo; (
                  {dataset.report.standardizedCategoryCount.toLocaleString()} updated)
                </div>
              </div>
              <input
                type="checkbox"
                checked={dataset.config.standardizeCase}
                onChange={(e) => onUpdateConfig({ standardizeCase: e.target.checked })}
                className="mt-0.5 rounded border-slate-300 text-[#2563EB]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 py-1.5 border-t border-slate-100 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-[#1F2937]">
                  Remove exact duplicate records
                </div>
                <div className="text-[11px] text-[#64748B]">
                  {dataset.report.duplicatesRemoved.toLocaleString()} of{' '}
                  {dataset.report.duplicatesDetected.toLocaleString()} detected duplicates removed
                </div>
              </div>
              <input
                type="checkbox"
                checked={dataset.config.removeDuplicates}
                onChange={(e) => onUpdateConfig({ removeDuplicates: e.target.checked })}
                className="mt-0.5 rounded border-slate-300 text-[#2563EB]"
              />
            </label>

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <div>
                <div className="text-xs font-medium text-[#1F2937]">Missing numeric values</div>
                <div className="text-[11px] text-[#64748B]">
                  Exclude blank grade rows or impute auxiliary numeric nulls with column median
                </div>
              </div>
              <select
                value={dataset.config.missingNumericStrategy}
                onChange={(e) =>
                  onUpdateConfig({
                    missingNumericStrategy: e.target.value as 'exclude' | 'median',
                  })
                }
                className="h-8 px-2.5 rounded border border-slate-200 bg-white text-xs text-[#1F2937]"
              >
                <option value="exclude">Exclude blank grades</option>
                <option value="median">Median impute predictors</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Schema Profiling Table */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Detected Schema &amp; Column Quality Audit
            </h2>
            <p className="text-xs text-[#64748B]">
              Verify column types, missingness, and toggle columns included in the analytical model.
            </p>
          </div>
          <span className="text-xs text-[#64748B] font-mono tabular-nums whitespace-nowrap">
            {dataset.profiles.filter((p) => p.included).length} / {dataset.profiles.length} active
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-medium">
                <th className="py-2.5 px-4 w-12">Use</th>
                <th className="py-2.5 px-4">Column Name</th>
                <th className="py-2.5 px-4">Data Type</th>
                <th className="py-2.5 px-4">Detected Role</th>
                <th className="py-2.5 px-4 text-right">Unique</th>
                <th className="py-2.5 px-4 text-right">Missing</th>
                <th className="py-2.5 px-4 text-right">Range / Top Values</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.profiles.map((p) => {
                const isPrimary = p.name === dataset.config.primaryGradeColumn;
                return (
                  <tr
                    key={p.name}
                    className={`hover:bg-[#F5F7FB]/70 transition-colors ${
                      !p.included ? 'opacity-50' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        disabled={isPrimary}
                        onClick={() => toggleExcluded(p.name)}
                        aria-label={`Include ${p.name}`}
                        className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                          p.included
                            ? 'bg-[#2563EB] border-[#2563EB] text-white'
                            : 'bg-white border-slate-300 text-transparent'
                        } ${isPrimary ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#1F2937]">
                      <span>{p.name}</span>
                      {isPrimary && (
                        <span className="ml-2 text-[11px] font-medium text-[#2563EB]">
                          · Primary Grade
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <select
                        value={p.kind}
                        onChange={(e) => setColKind(p.name, e.target.value as ColumnKind)}
                        className="h-7 px-2 rounded border border-slate-200 bg-white text-xs text-[#1F2937]"
                      >
                        <option value="numeric">Numeric</option>
                        <option value="categorical">Categorical</option>
                        <option value="identifier">Identifier</option>
                        <option value="date">Date / Period</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-4 text-[#64748B]">
                      {ROLE_LABELS[p.semanticRole] ?? 'Attribute'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1F2937]">
                      {p.uniqueCount.toLocaleString()}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                        p.missingCount > 0 ? 'text-[#B45309] font-medium' : 'text-[#64748B]'
                      }`}
                    >
                      {p.missingCount.toLocaleString()} ({formatPct(p.missingPct, 1)})
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#64748B] font-mono tabular-nums max-w-[260px] truncate">
                      {p.kind === 'numeric' && p.min !== null
                        ? `${formatNum(p.min, 1)} – ${formatNum(p.max, 1)} (avg ${formatNum(p.mean, 2)})`
                        : p.topValues
                            .slice(0, 3)
                            .map((t) => t.value)
                            .join(', ') || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data Preview Table */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#142B4A]" />
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Table Preview (First 12 Rows)
            </h2>
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-[#F5F7FB] rounded-md">
            <button
              type="button"
              onClick={() => setPreviewMode('cleaned')}
              className={`px-3 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                previewMode === 'cleaned'
                  ? 'bg-white text-[#142B4A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#142B4A]'
              }`}
            >
              Cleaned Output
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('raw')}
              className={`px-3 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                previewMode === 'raw'
                  ? 'bg-white text-[#142B4A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#142B4A]'
              }`}
            >
              Original Source
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-medium">
                <th className="py-2 px-3 w-10 text-right">#</th>
                {previewCols.slice(0, 12).map((col) => (
                  <th key={col} className="py-2 px-3 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {previewRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-[#F5F7FB]/60">
                  <td className="py-2 px-3 text-right text-[#94A3B8] font-mono tabular-nums">
                    {idx + 1}
                  </td>
                  {previewCols.slice(0, 12).map((col) => {
                    const val = row[col];
                    const isNum = typeof val === 'number';
                    return (
                      <td
                        key={col}
                        className={`py-2 px-3 whitespace-nowrap max-w-[180px] truncate ${
                          isNum ? 'font-mono tabular-nums text-[#142B4A]' : 'text-[#1F2937]'
                        }`}
                      >
                        {val === null || val === undefined || val === '' ? (
                          <span className="text-[#94A3B8] italic">null</span>
                        ) : (
                          String(val)
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
