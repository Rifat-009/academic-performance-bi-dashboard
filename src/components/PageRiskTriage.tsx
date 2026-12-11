import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { AlertTriangle, Download, FileSpreadsheet, Shield } from 'lucide-react';
import type { CleanRow, DatasetState, FilterState } from '../types/analytics';
import { computeRiskTriage } from '../utils/advancedStats';
import { exportRowsToCsv, exportRowsToExcel, getExportableColumns } from '../utils/exporters';
import { formatNum, formatPct, getDynamicTitle } from '../utils/stats';
import { KpiCard } from './KpiCard';
import { ReportPageTooltip } from './CustomTooltip';

interface PageRiskTriageProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  filters: FilterState;
}

export const PageRiskTriage: React.FC<PageRiskTriageProps> = ({
  dataset,
  filteredRows,
  filters,
}) => {
  const { config, profiles } = dataset;
  const gradeCol = config.primaryGradeColumn;

  const [zThreshold, setZThreshold] = useState(2.0);
  const [dropThresholdPct, setDropThresholdPct] = useState(15);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'High Risk' | 'Watch' | 'High Outlier'>('all');

  const triage = useMemo(
    () => computeRiskTriage(filteredRows, config, profiles, zThreshold, dropThresholdPct),
    [filteredRows, config, profiles, zThreshold, dropThresholdPct]
  );

  const visibleFlagged = useMemo(() => {
    if (severityFilter === 'all') return triage.flagged;
    return triage.flagged.filter((f) => f.severity === severityFilter);
  }, [triage.flagged, severityFilter]);

  const safeCols = useMemo(
    () => getExportableColumns(profiles, true).slice(0, 7),
    [profiles]
  );

  const piiHiddenCount = useMemo(
    () => profiles.filter((p) => p.included && p.semanticRole === 'pii').length,
    [profiles]
  );

  const scatterPoints = useMemo(() => {
    const stride = triage.flagged.length > 300 ? Math.ceil(triage.flagged.length / 300) : 1;
    return triage.flagged
      .filter((_, i) => i % stride === 0)
      .map((f) => ({
        rowIndex: f.rowIndex,
        grade: f.grade,
        zScore: Number(f.zScore.toFixed(2)),
        severity: f.severity,
        reasons: f.riskReasons.join(' · '),
      }));
  }, [triage.flagged]);

  const exportFlaggedRows = (format: 'xlsx' | 'csv') => {
    const rowsToExport: CleanRow[] = visibleFlagged.map((f) => ({
      Row_Index: f.rowIndex,
      Severity: f.severity,
      Risk_Reasons: f.riskReasons.join('; '),
      Z_Score: Number(f.zScore.toFixed(2)),
      ...(f.gradeDrop !== null ? { Grade_Change: Number(f.gradeDrop.toFixed(2)) } : {}),
      ...Object.fromEntries(safeCols.map((c) => [c, f.row[c] ?? null])),
    }));
    const exportCols = [
      'Row_Index',
      'Severity',
      'Risk_Reasons',
      'Z_Score',
      ...(triage.previousGradeCol ? ['Grade_Change'] : []),
      ...safeCols,
    ];
    if (format === 'xlsx') {
      exportRowsToExcel(rowsToExport, exportCols, `${dataset.fileName}_Risk_Triage`);
    } else {
      exportRowsToCsv(rowsToExport, exportCols, `${dataset.fileName}_Risk_Triage`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Export */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
            OUTLIER &amp; EARLY-WARNING RISK TRIAGE
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {getDynamicTitle(
              `Tukey IQR Fences, Z-Score Anomalies${
                triage.previousGradeCol ? ` & Steep Drops vs ${triage.previousGradeCol}` : ''
              }`,
              filters
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={visibleFlagged.length === 0}
            onClick={() => exportFlaggedRows('csv')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#64748B]" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={visibleFlagged.length === 0}
            onClick={() => exportFlaggedRows('xlsx')}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-[#DC2626] text-white text-xs font-medium hover:bg-[#B91C1C] cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Advising List (.xlsx)
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        <KpiCard
          label="Total Flagged Records"
          value={triage.flagged.length.toLocaleString()}
          statusText={formatPct(
            triage.totalEvaluated > 0 ? (triage.flagged.length / triage.totalEvaluated) * 100 : 0,
            1
          )}
          sublabel={`Out of ${triage.totalEvaluated.toLocaleString()} evaluated`}
          tone={triage.flagged.length > 0 ? 'danger' : 'teal'}
        />
        <KpiCard
          label="Low IQR Outliers"
          value={triage.lowOutlierCount.toLocaleString()}
          sublabel={`Below fence < ${formatNum(triage.lowerFence, 2)}`}
          tone="danger"
        />
        <KpiCard
          label="High IQR Outliers"
          value={triage.highOutlierCount.toLocaleString()}
          sublabel={`Above fence > ${formatNum(triage.upperFence, 2)}`}
          tone="teal"
        />
        <KpiCard
          label={`Z-Score Anomalies (|z| ≥ ${zThreshold.toFixed(1)})`}
          value={triage.zScoreAnomalyCount.toLocaleString()}
          sublabel={`Mean ${formatNum(triage.mean, 2)} · SD ${formatNum(triage.stdDev, 2)}`}
          tone="warning"
        />
        <KpiCard
          label="Steep Grade Drops"
          value={triage.previousGradeCol ? triage.steepDropCount.toLocaleString() : 'N/A'}
          sublabel={
            triage.previousGradeCol
              ? `vs ${triage.previousGradeCol} (≥${dropThresholdPct}% drop)`
              : 'No prior grade column'
          }
          tone={triage.steepDropCount > 0 ? 'danger' : 'neutral'}
        />
      </div>

      {/* Sensitivity Controls + Z-Score Visual */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-lg p-5 space-y-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
              <h2 className="text-sm font-semibold text-[#142B4A]">Detection Sensitivity</h2>
            </div>
            <p className="text-xs text-[#64748B]">
              Tune statistical thresholds to calibrate advising workload
            </p>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-[#1F2937]">Z-Score Cutoff (|z| ≥)</span>
              <span className="font-mono tabular-nums font-semibold text-[#142B4A]">
                {zThreshold.toFixed(1)}σ
              </span>
            </div>
            <input
              type="range"
              min={1.5}
              max={3.0}
              step={0.1}
              value={zThreshold}
              onChange={(e) => setZThreshold(Number(e.target.value))}
              className="w-full accent-[#2563EB] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#64748B] font-mono">
              <span>1.5σ (Broader)</span>
              <span>2.0σ</span>
              <span>3.0σ (Strict)</span>
            </div>
          </div>

          {triage.previousGradeCol && (
            <div className="pt-3 border-t border-slate-100">
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-[#1F2937]">Grade Drop Alert (% of scale)</span>
                <span className="font-mono tabular-nums font-semibold text-[#DC2626]">
                  ≥ {dropThresholdPct}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={35}
                step={5}
                value={dropThresholdPct}
                onChange={(e) => setDropThresholdPct(Number(e.target.value))}
                className="w-full accent-[#DC2626] cursor-pointer"
              />
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs text-[#64748B]">
            <div className="flex justify-between">
              <span>Q1 / Q3 Quartiles</span>
              <span className="font-mono tabular-nums text-[#142B4A]">
                {formatNum(triage.q1, 2)} / {formatNum(triage.q3, 2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Interquartile Range (IQR)</span>
              <span className="font-mono tabular-nums text-[#142B4A]">
                {formatNum(triage.iqr, 2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Tukey 1.5×IQR Fences</span>
              <span className="font-mono tabular-nums text-[#142B4A]">
                {formatNum(triage.lowerFence, 1)} to {formatNum(triage.upperFence, 1)}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200/90 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-[#142B4A]">
            Flagged Records Map ({gradeCol} vs. Standardized Z-Score)
          </h2>
          <p className="text-xs text-[#64748B] mb-3">
            Dashed lines mark ±{zThreshold.toFixed(1)}σ boundaries ·{' '}
            <span className="text-[#DC2626] font-medium">High Risk</span> ·{' '}
            <span className="text-[#B45309] font-medium">Watch</span> ·{' '}
            <span className="text-[#0F766E] font-medium">High Outlier</span>
          </p>

          <div className="h-[235px] w-full">
            {scatterPoints.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
                No statistical anomalies detected at the current ±{zThreshold.toFixed(1)}σ cutoff.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, left: -12, bottom: 14 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    dataKey="grade"
                    name={gradeCol}
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <YAxis
                    type="number"
                    dataKey="zScore"
                    name="Z-Score"
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <ZAxis range={[45, 45]} />
                  <ReferenceLine y={zThreshold} stroke="#0F766E" strokeDasharray="4 4" />
                  <ReferenceLine y={-zThreshold} stroke="#DC2626" strokeDasharray="4 4" />
                  <ReferenceLine y={0} stroke="#CBD5E1" />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload;
                      return (
                        <ReportPageTooltip
                          title={`Record #${pt.rowIndex} (${pt.severity})`}
                          subtitle={pt.reasons}
                          rows={[
                            { label: gradeCol, value: formatNum(pt.grade, 2), emphasis: 'navy' },
                            {
                              label: 'Z-Score',
                              value: `${pt.zScore >= 0 ? '+' : ''}${pt.zScore.toFixed(2)}σ`,
                              emphasis: pt.zScore < 0 ? 'danger' : 'teal',
                            },
                          ]}
                        />
                      );
                    }}
                  />
                  <Scatter
                    name="Flagged"
                    data={scatterPoints}
                    fillOpacity={0.8}
                    isAnimationActive={false}
                  >
                    {scatterPoints.map((pt) => (
                      <Cell
                        key={pt.rowIndex}
                        fill={
                          pt.severity === 'High Risk'
                            ? '#DC2626'
                            : pt.severity === 'Watch'
                            ? '#F59E0B'
                            : '#0F766E'
                        }
                      />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Early-Warning Advising Triage Table */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Early-Warning Advising Queue (Top 50 Flagged Records)
            </h2>
            <p className="text-xs text-[#64748B]">
              Ranked by severity and lowest {gradeCol}
              {piiHiddenCount > 0 ? ` · ${piiHiddenCount} PII column(s) masked` : ''}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {piiHiddenCount > 0 && (
              <span className="inline-flex items-center gap-1 text-xs text-[#0F766E]">
                <Shield className="w-3.5 h-3.5" />
                PII Protected
              </span>
            )}
            <div className="flex items-center gap-1 p-0.5 bg-[#F5F7FB] rounded-md">
              {(['all', 'High Risk', 'Watch', 'High Outlier'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    severityFilter === sev
                      ? 'bg-white text-[#142B4A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#142B4A]'
                  }`}
                >
                  {sev === 'all' ? 'All' : sev}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-medium">
                <th className="py-2.5 px-3.5">Row</th>
                <th className="py-2.5 px-3.5">Priority</th>
                <th className="py-2.5 px-3.5 text-right">{gradeCol}</th>
                <th className="py-2.5 px-3.5 text-right">Z-Score</th>
                {triage.previousGradeCol && (
                  <th className="py-2.5 px-3.5 text-right">Change vs {triage.previousGradeCol}</th>
                )}
                <th className="py-2.5 px-3.5">Trigger Reasons</th>
                {safeCols
                  .filter((c) => c !== gradeCol && c !== triage.previousGradeCol)
                  .slice(0, 4)
                  .map((col) => (
                    <th key={col} className="py-2.5 px-3.5 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleFlagged.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-[#64748B]">
                    No flagged records match the selected severity filter.
                  </td>
                </tr>
              ) : (
                visibleFlagged.slice(0, 50).map((f) => {
                  const sevClass =
                    f.severity === 'High Risk'
                      ? 'text-[#DC2626] font-semibold'
                      : f.severity === 'Watch'
                      ? 'text-[#B45309] font-medium'
                      : 'text-[#0F766E] font-medium';
                  return (
                    <tr key={f.rowIndex} className="hover:bg-[#F5F7FB]/80">
                      <td className="py-2 px-3.5 font-mono tabular-nums text-[#64748B]">
                        #{f.rowIndex}
                      </td>
                      <td className={`py-2 px-3.5 whitespace-nowrap ${sevClass}`}>{f.severity}</td>
                      <td className="py-2 px-3.5 text-right font-mono tabular-nums font-semibold text-[#142B4A]">
                        {formatNum(f.grade, 2)}
                      </td>
                      <td
                        className={`py-2 px-3.5 text-right font-mono tabular-nums ${
                          f.zScore < 0 ? 'text-[#DC2626]' : 'text-[#0F766E]'
                        }`}
                      >
                        {f.zScore >= 0 ? '+' : ''}
                        {f.zScore.toFixed(2)}σ
                      </td>
                      {triage.previousGradeCol && (
                        <td
                          className={`py-2 px-3.5 text-right font-mono tabular-nums ${
                            f.gradeDrop !== null && f.gradeDrop < 0
                              ? 'text-[#DC2626] font-medium'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {f.gradeDrop !== null
                            ? `${f.gradeDrop >= 0 ? '+' : ''}${formatNum(f.gradeDrop, 1)}`
                            : '—'}
                        </td>
                      )}
                      <td className="py-2 px-3.5 text-[#475569]">{f.riskReasons.join(' · ')}</td>
                      {safeCols
                        .filter((c) => c !== gradeCol && c !== triage.previousGradeCol)
                        .slice(0, 4)
                        .map((col) => (
                          <td
                            key={col}
                            className="py-2 px-3.5 whitespace-nowrap text-[#1F2937] max-w-[140px] truncate"
                          >
                            {f.row[col] === null || f.row[col] === undefined
                              ? '—'
                              : String(f.row[col])}
                          </td>
                        ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
