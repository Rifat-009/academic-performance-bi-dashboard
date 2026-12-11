import React, { useMemo } from 'react';
import { ArrowLeft, Shield } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CleanRow, DatasetState, DrillThroughTarget } from '../types/analytics';
import {
  buildGradeHistogram,
  computeSummaryMetrics,
  formatNum,
  formatPct,
} from '../utils/stats';
import { KpiCard } from './KpiCard';
import { ReportPageTooltip } from './CustomTooltip';

interface DrillThroughModalProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  target: DrillThroughTarget;
  onClose: () => void;
}

export const DrillThroughModal: React.FC<DrillThroughModalProps> = ({
  dataset,
  filteredRows,
  target,
  onClose,
}) => {
  const { config, profiles } = dataset;
  const gradeCol = config.primaryGradeColumn;

  const cohortRows = useMemo(() => {
    return filteredRows.filter((r) => {
      const v = r[target.column];
      const str = v === null || v === undefined || String(v).trim() === '' ? '(Blank)' : String(v);
      return str === target.value;
    });
  }, [filteredRows, target]);

  const cohortMetrics = useMemo(
    () => computeSummaryMetrics(cohortRows, config),
    [cohortRows, config]
  );

  const overallMetrics = useMemo(
    () => computeSummaryMetrics(filteredRows, config),
    [filteredRows, config]
  );

  const histogram = useMemo(
    () => buildGradeHistogram(cohortRows, config, 8),
    [cohortRows, config]
  );

  // Automatically exclude PII columns to protect personal student data (Section 11.D)
  const safeColumns = useMemo(() => {
    const piiCols = new Set(profiles.filter((p) => p.semanticRole === 'pii').map((p) => p.name));
    return profiles
      .filter((p) => p.included && !piiCols.has(p.name))
      .map((p) => p.name)
      .slice(0, 10);
  }, [profiles]);

  const hiddenPiiCount = useMemo(
    () => profiles.filter((p) => p.included && p.semanticRole === 'pii').length,
    [profiles]
  );

  const deltaVsOverall =
    cohortMetrics.avgGrade !== null && overallMetrics.avgGrade !== null
      ? cohortMetrics.avgGrade - overallMetrics.avgGrade
      : null;

  return (
    <div className="space-y-5">
      {/* Drill-through Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/90 rounded-lg px-5 py-3.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#142B4A] text-white text-xs font-medium hover:bg-[#1E3A61] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </button>
          <div>
            <div className="text-[11px] text-[#64748B]">
              Drill-Through Detail · {target.column}
            </div>
            <h1 className="text-base font-bold text-[#142B4A] leading-tight">{target.value}</h1>
          </div>
        </div>

        <div className="text-xs text-[#64748B] font-mono tabular-nums">
          {cohortRows.length.toLocaleString()} of {filteredRows.length.toLocaleString()} filtered
          records (
          {formatPct(
            filteredRows.length > 0 ? (cohortRows.length / filteredRows.length) * 100 : 0,
            1
          )}
          )
        </div>
      </div>

      {/* Cohort KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard
          label={cohortMetrics.distinctStudents !== null ? 'Cohort Students' : 'Cohort Records'}
          value={
            cohortMetrics.distinctStudents !== null
              ? cohortMetrics.distinctStudents.toLocaleString()
              : cohortMetrics.totalRecords.toLocaleString()
          }
          tone="navy"
        />
        <KpiCard
          label={`Average ${gradeCol}`}
          value={formatNum(cohortMetrics.avgGrade, 2)}
          statusText={
            deltaVsOverall !== null
              ? `${deltaVsOverall >= 0 ? '+' : ''}${formatNum(deltaVsOverall, 2)} vs overall`
              : undefined
          }
          tone={deltaVsOverall !== null && deltaVsOverall < 0 ? 'danger' : 'teal'}
        />
        <KpiCard
          label="Median Grade"
          value={formatNum(cohortMetrics.medianGrade, 2)}
          sublabel={`SD ${formatNum(cohortMetrics.stdDevGrade, 2)}`}
          tone="blue"
        />
        <KpiCard
          label="Min – Max Range"
          value={`${formatNum(cohortMetrics.minGrade, 1)}–${formatNum(cohortMetrics.maxGrade, 1)}`}
          tone="neutral"
        />
        {cohortMetrics.tiersEnabled && (
          <>
            <KpiCard
              label="High Performance"
              value={cohortMetrics.highCount.toLocaleString()}
              statusText={formatPct(cohortMetrics.highPct, 1)}
              tone="teal"
            />
            <KpiCard
              label="Low Performance"
              value={cohortMetrics.lowCount.toLocaleString()}
              statusText={formatPct(cohortMetrics.lowPct, 1)}
              tone="danger"
            />
          </>
        )}
      </div>

      {/* Cohort Distribution */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-[#142B4A] mb-1">
          {gradeCol} Distribution within {target.column}: {target.value}
        </h2>
        <p className="text-xs text-[#64748B] mb-4">
          Local score distribution across filtered cohort records
        </p>

        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={histogram} margin={{ top: 8, right: 16, left: -12, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const b = payload[0].payload;
                  return (
                    <ReportPageTooltip
                      title={`Interval: ${b.label}`}
                      rows={[
                        { label: 'Records', value: b.count.toLocaleString(), emphasis: 'navy' },
                        { label: 'Cohort Share', value: formatPct(b.pct, 1) },
                      ]}
                    />
                  );
                }}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={42}>
                {histogram.map((bin, idx) => (
                  <Cell
                    key={idx}
                    fill={
                      bin.dominantTier === 'High Performance'
                        ? '#0F766E'
                        : bin.dominantTier === 'Low Performance'
                        ? '#DC2626'
                        : '#2563EB'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Privacy-Safe Record Preview */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Cohort Records Preview (First 25 Rows)
            </h2>
            <p className="text-xs text-[#64748B]">
              Sorted by lowest {gradeCol} first to support academic advising review
            </p>
          </div>
          {hiddenPiiCount > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-[#0F766E]">
              <Shield className="w-3.5 h-3.5" />
              <span>{hiddenPiiCount} personal identifier column(s) masked</span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-medium">
                {safeColumns.map((col) => (
                  <th key={col} className="py-2.5 px-3.5 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...cohortRows]
                .sort((a, b) => {
                  const av = typeof a[gradeCol] === 'number' ? (a[gradeCol] as number) : Infinity;
                  const bv = typeof b[gradeCol] === 'number' ? (b[gradeCol] as number) : Infinity;
                  return av - bv;
                })
                .slice(0, 25)
                .map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F5F7FB]/70">
                    {safeColumns.map((col) => {
                      const val = row[col];
                      const isGrade = col === gradeCol;
                      const isNum = typeof val === 'number';
                      return (
                        <td
                          key={col}
                          className={`py-2 px-3.5 whitespace-nowrap ${
                            isGrade
                              ? 'font-mono tabular-nums font-semibold text-[#142B4A]'
                              : isNum
                              ? 'font-mono tabular-nums text-[#1F2937]'
                              : 'text-[#1F2937]'
                          }`}
                        >
                          {val === null || val === undefined ? '—' : String(val)}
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
