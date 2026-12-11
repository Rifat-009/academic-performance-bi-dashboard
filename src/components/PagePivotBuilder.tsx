import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { CleanRow, DatasetState, FilterState } from '../types/analytics';
import { computePivotTable, type PivotAggregation } from '../utils/advancedStats';
import { exportRowsToCsv, exportRowsToExcel } from '../utils/exporters';
import { formatNum, getCategorizableColumns, getDynamicTitle } from '../utils/stats';
import { ReportPageTooltip } from './CustomTooltip';

interface PagePivotBuilderProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  filters: FilterState;
}

type ChartMode = 'matrix' | 'bar' | 'line' | 'area';

const SERIES_COLORS = ['#142B4A', '#2563EB', '#0F766E', '#F59E0B', '#DC2626', '#60A5FA', '#64748B'];

const AGG_LABELS: Record<PivotAggregation, string> = {
  mean: 'Average (Mean)',
  median: 'Median',
  count: 'Record Count',
  min: 'Minimum',
  max: 'Maximum',
  stdDev: 'Std Deviation',
};

function getHeatBg(val: number | null, min: number, max: number): { bg: string; text: string } {
  if (val === null) return { bg: 'transparent', text: '#94A3B8' };
  const span = max - min;
  if (span <= 0) return { bg: '#EFF6FF', text: '#142B4A' };
  const ratio = (val - min) / span;
  if (ratio >= 0.8) return { bg: '#2563EB', text: '#FFFFFF' };
  if (ratio >= 0.55) return { bg: '#93C5FD', text: '#142B4A' };
  if (ratio >= 0.3) return { bg: '#DBEAFE', text: '#142B4A' };
  return { bg: '#F8FAFC', text: '#1F2937' };
}

export const PagePivotBuilder: React.FC<PagePivotBuilderProps> = ({
  dataset,
  filteredRows,
  filters,
}) => {
  const { config, profiles, hasDerivedAgeGroup } = dataset;

  const dimensions = useMemo(
    () => getCategorizableColumns(profiles, hasDerivedAgeGroup),
    [profiles, hasDerivedAgeGroup]
  );

  const numericCols = useMemo(
    () =>
      profiles
        .filter((p) => p.included && p.kind === 'numeric' && p.semanticRole !== 'student_id')
        .map((p) => p.name),
    [profiles]
  );

  const [rowDimState, setRowDimState] = useState<string>('');
  const [colDimState, setColDimState] = useState<string>('');
  const [valColState, setValColState] = useState<string>('');
  const [agg, setAgg] = useState<PivotAggregation>('mean');
  const [chartMode, setChartMode] = useState<ChartMode>('matrix');

  const rowDim =
    rowDimState && dimensions.includes(rowDimState) ? rowDimState : dimensions[0] ?? '';
  const colDim =
    colDimState && dimensions.includes(colDimState) && colDimState !== rowDim
      ? colDimState
      : null;
  const valCol =
    valColState && numericCols.includes(valColState)
      ? valColState
      : config.primaryGradeColumn || numericCols[0] || '';

  const pivot = useMemo(() => {
    if (!rowDim || !valCol) return null;
    return computePivotTable(filteredRows, rowDim, colDim, valCol, agg);
  }, [filteredRows, rowDim, colDim, valCol, agg]);

  const chartData = useMemo(() => {
    if (!pivot) return [];
    return pivot.rowKeys.map((rk) => {
      const entry: Record<string, string | number | null> = { row: rk };
      for (const ck of pivot.colKeys) {
        const v = pivot.cells[rk]?.[ck]?.value ?? null;
        entry[ck] = v !== null ? Number(v.toFixed(2)) : null;
      }
      return entry;
    });
  }, [pivot]);

  const handleExportPivot = (format: 'xlsx' | 'csv') => {
    if (!pivot) return;
    const exportCols = [rowDim, ...pivot.colKeys, 'Row_Total'];
    const exportRows: CleanRow[] = pivot.rowKeys.map((rk) => {
      const rowObj: CleanRow = { [rowDim]: rk };
      for (const ck of pivot.colKeys) {
        const v = pivot.cells[rk]?.[ck]?.value;
        rowObj[ck] = v !== null && v !== undefined ? Number(v.toFixed(2)) : null;
      }
      const rt = pivot.rowTotals[rk]?.value;
      rowObj['Row_Total'] = rt !== null && rt !== undefined ? Number(rt.toFixed(2)) : null;
      return rowObj;
    });
    const prefix = `Pivot_${rowDim}_${agg}_${valCol}`;
    if (format === 'xlsx') {
      exportRowsToExcel(exportRows, exportCols, prefix);
    } else {
      exportRowsToCsv(exportRows, exportCols, prefix);
    }
  };

  const decimals = agg === 'count' ? 0 : 2;

  const renderPivotTooltip = ({
    active,
    payload,
    label,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ name?: string | number; value?: unknown }>;
    label?: string | number;
  }) => {
    if (!active || !payload?.length) return null;
    return (
      <ReportPageTooltip
        title={`${rowDim}: ${label ?? ''}`}
        subtitle={`${AGG_LABELS[agg]} of ${valCol}`}
        rows={payload.map((entry, idx) => ({
          label: String(entry.name ?? ''),
          value:
            typeof entry.value === 'number'
              ? formatNum(entry.value, decimals)
              : String(entry.value ?? '—'),
          emphasis: idx === 0 ? 'navy' : undefined,
        }))}
      />
    );
  };

  return (
    <div className="space-y-5">
      {/* Header + Export */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
            AD-HOC PIVOT TABLE &amp; CUSTOM CHART BUILDER
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {getDynamicTitle(
              'Self-Service Cross-Tabulation, Multi-Series Visuals & Direct Excel Export',
              filters
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!pivot || pivot.rowKeys.length === 0}
            onClick={() => handleExportPivot('csv')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#64748B]" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={!pivot || pivot.rowKeys.length === 0}
            onClick={() => handleExportPivot('xlsx')}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0D625B] cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Pivot (.xlsx)
          </button>
        </div>
      </div>

      {/* Pivot Configuration Bar */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="piv-row" className="block text-[11px] font-medium text-[#64748B] mb-1">
              Rows (X-Axis)
            </label>
            <select
              id="piv-row"
              value={rowDim}
              onChange={(e) => setRowDimState(e.target.value)}
              className="h-9 px-3 rounded-md border border-slate-200 bg-white text-xs text-[#142B4A] font-medium min-w-[140px]"
            >
              {dimensions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="piv-col" className="block text-[11px] font-medium text-[#64748B] mb-1">
              Columns (Legend Split)
            </label>
            <select
              id="piv-col"
              value={colDim ?? ''}
              onChange={(e) => setColDimState(e.target.value)}
              className="h-9 px-3 rounded-md border border-slate-200 bg-white text-xs text-[#1F2937] min-w-[140px]"
            >
              <option value="">None (1D Summary)</option>
              {dimensions
                .filter((d) => d !== rowDim)
                .map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="piv-val" className="block text-[11px] font-medium text-[#64748B] mb-1">
              Numeric Measure
            </label>
            <select
              id="piv-val"
              value={valCol}
              onChange={(e) => setValColState(e.target.value)}
              className="h-9 px-3 rounded-md border border-slate-200 bg-white text-xs text-[#1F2937] min-w-[140px]"
            >
              {numericCols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="piv-agg" className="block text-[11px] font-medium text-[#64748B] mb-1">
              Aggregation
            </label>
            <select
              id="piv-agg"
              value={agg}
              onChange={(e) => setAgg(e.target.value as PivotAggregation)}
              className="h-9 px-3 rounded-md border border-slate-200 bg-white text-xs text-[#1F2937] min-w-[140px]"
            >
              {(Object.keys(AGG_LABELS) as PivotAggregation[]).map((k) => (
                <option key={k} value={k}>
                  {AGG_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Visual Mode Switcher */}
        <div className="flex items-center gap-1 p-1 bg-[#F5F7FB] rounded-md">
          {(
            [
              { id: 'matrix', label: 'Pivot Matrix' },
              { id: 'bar', label: 'Bar' },
              { id: 'line', label: 'Line' },
              { id: 'area', label: 'Area' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setChartMode(mode.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                chartMode === mode.id
                  ? 'bg-white text-[#142B4A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#142B4A]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Pivot Canvas */}
      {!pivot || pivot.rowKeys.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-lg p-10 text-center text-xs text-[#64748B]">
          Requires at least one categorical dimension and one numeric column in the active filter
          selection.
        </div>
      ) : chartMode === 'matrix' ? (
        <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#142B4A]">
                {AGG_LABELS[agg]} of {valCol} by {rowDim}
                {colDim ? ` × ${colDim}` : ''}
              </h2>
              <p className="text-xs text-[#64748B]">
                Heatmap intensity scales linearly from minimum ({formatNum(pivot.minCell, decimals)})
                to maximum ({formatNum(pivot.maxCell, decimals)})
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#64748B]">
              Grand Total: {formatNum(pivot.grandTotal.value, decimals)} (n=
              {pivot.grandTotal.count.toLocaleString()})
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-medium">
                  <th className="py-2.5 px-4 whitespace-nowrap">{rowDim}</th>
                  {pivot.colKeys.map((ck) => (
                    <th key={ck} className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      {ck}
                    </th>
                  ))}
                  <th className="py-2.5 px-4 text-right whitespace-nowrap text-[#142B4A] font-semibold border-l border-slate-200">
                    Row Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pivot.rowKeys.map((rk) => (
                  <tr key={rk} className="hover:bg-[#F5F7FB]/50">
                    <td className="py-2.5 px-4 font-medium text-[#142B4A] whitespace-nowrap">
                      {rk}
                    </td>
                    {pivot.colKeys.map((ck) => {
                      const cell = pivot.cells[rk]?.[ck];
                      const style = getHeatBg(cell?.value ?? null, pivot.minCell, pivot.maxCell);
                      return (
                        <td
                          key={ck}
                          title={cell ? `Count: ${cell.count}` : 'No records'}
                          style={{ backgroundColor: style.bg, color: style.text }}
                          className="py-2.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap border-l border-white/60"
                        >
                          {cell?.value !== null && cell?.value !== undefined
                            ? formatNum(cell.value, decimals)
                            : '—'}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#142B4A] bg-[#F8FAFC] border-l border-slate-200">
                      {formatNum(pivot.rowTotals[rk]?.value, decimals)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#F8FAFC] border-t-2 border-slate-200 font-semibold text-[#142B4A]">
                  <td className="py-2.5 px-4">Column Total</td>
                  {pivot.colKeys.map((ck) => (
                    <td
                      key={ck}
                      className="py-2.5 px-3.5 text-right font-mono tabular-nums"
                    >
                      {formatNum(pivot.colTotals[ck]?.value, decimals)}
                    </td>
                  ))}
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums border-l border-slate-200 text-[#2563EB]">
                    {formatNum(pivot.grandTotal.value, decimals)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#142B4A]">
              {AGG_LABELS[agg]} of {valCol} by {rowDim}
              {colDim ? ` (Split by ${colDim})` : ''}
            </h2>
            <p className="text-xs text-[#64748B]">
              Interactive self-service visualization bound to active slicers
            </p>
          </div>

          <div className="h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'bar' ? (
                <BarChart data={chartData} margin={{ top: 10, right: 20, left: -6, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="row"
                    tick={{ fontSize: 11, fill: '#1F2937' }}
                    angle={-20}
                    textAnchor="end"
                    height={48}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip content={renderPivotTooltip} />
                  {pivot.colKeys.length > 1 && <Legend wrapperStyle={{ fontSize: '11px' }} />}
                  {pivot.colKeys.map((ck, i) => (
                    <Bar
                      key={ck}
                      dataKey={ck}
                      name={ck === 'All' ? `${AGG_LABELS[agg]} (${valCol})` : ck}
                      fill={SERIES_COLORS[i % SERIES_COLORS.length]}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={36}
                    />
                  ))}
                </BarChart>
              ) : chartMode === 'line' ? (
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: -6, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="row"
                    tick={{ fontSize: 11, fill: '#1F2937' }}
                    angle={-20}
                    textAnchor="end"
                    height={48}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip content={renderPivotTooltip} />
                  {pivot.colKeys.length > 1 && <Legend wrapperStyle={{ fontSize: '11px' }} />}
                  {pivot.colKeys.map((ck, i) => (
                    <Line
                      key={ck}
                      type="monotone"
                      dataKey={ck}
                      name={ck === 'All' ? `${AGG_LABELS[agg]} (${valCol})` : ck}
                      stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 3.5 }}
                      connectNulls
                    />
                  ))}
                </LineChart>
              ) : (
                <AreaChart data={chartData} margin={{ top: 10, right: 20, left: -6, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="row"
                    tick={{ fontSize: 11, fill: '#1F2937' }}
                    angle={-20}
                    textAnchor="end"
                    height={48}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip content={renderPivotTooltip} />
                  {pivot.colKeys.length > 1 && <Legend wrapperStyle={{ fontSize: '11px' }} />}
                  {pivot.colKeys.map((ck, i) => (
                    <Area
                      key={ck}
                      type="monotone"
                      dataKey={ck}
                      name={ck === 'All' ? `${AGG_LABELS[agg]} (${valCol})` : ck}
                      stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
                      fill={SERIES_COLORS[i % SERIES_COLORS.length]}
                      fillOpacity={0.18}
                      strokeWidth={2}
                      connectNulls
                    />
                  ))}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
