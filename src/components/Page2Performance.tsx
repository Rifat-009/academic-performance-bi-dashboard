import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight } from 'lucide-react';
import type { CleanRow, DatasetState, FilterState } from '../types/analytics';
import {
  computeGroupStats,
  computeSummaryMetrics,
  formatNum,
  formatPct,
  getCategorizableColumns,
  getDynamicTitle,
} from '../utils/stats';
import { BoxPlotChart } from './BoxPlotChart';
import { RechartsGroupTooltip, ReportPageTooltip } from './CustomTooltip';

interface Page2PerformanceProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  filters: FilterState;
  onToggleCrossFilter: (column: string, value: string) => void;
  onDrillThrough: (column: string, value: string) => void;
}

export const Page2Performance: React.FC<Page2PerformanceProps> = ({
  dataset,
  filteredRows,
  filters,
  onToggleCrossFilter,
  onDrillThrough,
}) => {
  const { config, profiles, hasDerivedAgeGroup } = dataset;
  const gradeCol = config.primaryGradeColumn;

  const groupableCols = useMemo(
    () => getCategorizableColumns(profiles, hasDerivedAgeGroup),
    [profiles, hasDerivedAgeGroup]
  );

  const subjectCol = useMemo(
    () => profiles.find((p) => groupableCols.includes(p.name) && p.semanticRole === 'subject')?.name ?? null,
    [profiles, groupableCols]
  );

  const schoolCol = useMemo(
    () => profiles.find((p) => groupableCols.includes(p.name) && p.semanticRole === 'school')?.name ?? null,
    [profiles, groupableCols]
  );

  const [selectedDimension, setSelectedDimension] = useState<string>('');
  const activeDim = useMemo(() => {
    if (selectedDimension && groupableCols.includes(selectedDimension)) return selectedDimension;
    return subjectCol ?? schoolCol ?? groupableCols[0] ?? '';
  }, [selectedDimension, groupableCols, subjectCol, schoolCol]);

  const metrics = useMemo(
    () => computeSummaryMetrics(filteredRows, config),
    [filteredRows, config]
  );

  const dimGroups = useMemo(
    () => (activeDim ? computeGroupStats(filteredRows, activeDim, config, 12) : []),
    [filteredRows, activeDim, config]
  );

  const schoolGroups = useMemo(
    () =>
      schoolCol && schoolCol !== activeDim
        ? computeGroupStats(filteredRows, schoolCol, config, 10)
        : [],
    [filteredRows, schoolCol, activeDim, config]
  );

  const activeCrossVal =
    filters.crossFilter?.column === activeDim ? filters.crossFilter.value : null;

  return (
    <div className="space-y-5">
      {/* Header + Dimension selector */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
            STUDENT ACADEMIC PERFORMANCE
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {getDynamicTitle(
              `Detailed Distribution, Spread & Group Benchmarking (${gradeCol})`,
              filters
            )}
          </p>
        </div>

        {groupableCols.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="p2-dim" className="text-xs text-[#64748B]">
              Analyze by:
            </label>
            <select
              id="p2-dim"
              value={activeDim}
              onChange={(e) => setSelectedDimension(e.target.value)}
              className="h-8 px-3 rounded-md border border-slate-200 bg-white text-xs text-[#142B4A] font-medium"
            >
              {groupableCols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Row 1: Box Plot Distribution + Average Grade Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Grade Distribution Box Plot by {activeDim || 'Group'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Displays interquartile range (Q1–Q3), median, mean, whiskers, and statistical outliers
            </p>
          </div>

          <BoxPlotChart
            groups={dimGroups}
            gradeLabel={gradeCol}
            activeGroup={activeCrossVal}
            onSelectGroup={(grp) => activeDim && onToggleCrossFilter(activeDim, grp)}
          />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Performance Category Breakdown by {activeDim || 'Group'}
            </h2>
            <p className="text-xs text-[#64748B]">
              {metrics.tiersEnabled
                ? '100% stacked tier proportion across each group'
                : 'Enable performance thresholds in Inspector to view tier splits'}
            </p>
          </div>

          <div className="h-[290px] w-full">
            {!metrics.tiersEnabled || dimGroups.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B] text-center px-6">
                {dimGroups.length === 0
                  ? 'No categorical grouping column available.'
                  : 'Performance categories are disabled.'}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dimGroups.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 6, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="group"
                    width={96}
                    tick={{ fontSize: 11, fill: '#1F2937' }}
                    tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const g = payload[0].payload;
                      return (
                        <ReportPageTooltip
                          title={g.group}
                          subtitle={`Tier Share (n=${g.count})`}
                          rows={[
                            {
                              label: 'High Performance',
                              value: `${formatPct(g.highPct, 1)} (${g.highCount})`,
                              emphasis: 'teal',
                            },
                            {
                              label: 'Moderate',
                              value: `${formatPct(g.modPct, 1)} (${g.modCount})`,
                              emphasis: 'navy',
                            },
                            {
                              label: 'Low Performance',
                              value: `${formatPct(g.lowPct, 1)} (${g.lowCount})`,
                              emphasis: 'danger',
                            },
                          ]}
                        />
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="highPct"
                    stackId="tier"
                    name="High"
                    fill="#0F766E"
                    maxBarSize={22}
                    className="cursor-pointer"
                    onClick={(d) => {
                      const grp = (d as { payload?: { group?: string } })?.payload?.group;
                      if (grp && activeDim) onToggleCrossFilter(activeDim, String(grp));
                    }}
                  />
                  <Bar
                    dataKey="modPct"
                    stackId="tier"
                    name="Moderate"
                    fill="#2563EB"
                    maxBarSize={22}
                    className="cursor-pointer"
                    onClick={(d) => {
                      const grp = (d as { payload?: { group?: string } })?.payload?.group;
                      if (grp && activeDim) onToggleCrossFilter(activeDim, String(grp));
                    }}
                  />
                  <Bar
                    dataKey="lowPct"
                    stackId="tier"
                    name="Low"
                    fill="#DC2626"
                    radius={[0, 3, 3, 0]}
                    maxBarSize={22}
                    className="cursor-pointer"
                    onClick={(d) => {
                      const grp = (d as { payload?: { group?: string } })?.payload?.group;
                      if (grp && activeDim) onToggleCrossFilter(activeDim, String(grp));
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Optional School / Institution Comparison (ONLY rendered if a real school column exists and differs from activeDim) */}
      {schoolCol && schoolGroups.length > 0 && (
        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Performance Comparison by {schoolCol}
              </h2>
              <p className="text-xs text-[#64748B]">
                Mean and median {gradeCol} compared against the overall average (
                {formatNum(metrics.avgGrade, 2)})
              </p>
            </div>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={schoolGroups} margin={{ top: 8, right: 20, left: -10, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="group" tick={{ fontSize: 11, fill: '#1F2937' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  content={
                    <RechartsGroupTooltip
                      gradeLabel={gradeCol}
                      tiersEnabled={metrics.tiersEnabled}
                    />
                  }
                />
                {metrics.avgGrade !== null && (
                  <ReferenceLine
                    y={metrics.avgGrade}
                    stroke="#142B4A"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                  />
                )}
                <Bar
                  dataKey="avgGrade"
                  name="Mean"
                  fill="#2563EB"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                  className="cursor-pointer"
                  onClick={(d) => {
                    const grp = (d as { payload?: { group?: string } })?.payload?.group;
                    if (grp) onToggleCrossFilter(schoolCol, String(grp));
                  }}
                />
                <Bar
                  dataKey="medianGrade"
                  name="Median"
                  fill="#0F766E"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                  className="cursor-pointer"
                  onClick={(d) => {
                    const grp = (d as { payload?: { group?: string } })?.payload?.group;
                    if (grp) onToggleCrossFilter(schoolCol, String(grp));
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Academic Performance Summary Table with Conditional Formatting + Drill-Through */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Academic Performance Summary Matrix ({activeDim || 'All Records'})
            </h2>
            <p className="text-xs text-[#64748B]">
              Select Drill Through on any row to inspect group distribution and anonymized records
            </p>
          </div>
          <span className="text-xs text-[#64748B] font-mono tabular-nums">
            Overall Mean: {formatNum(metrics.avgGrade, 2)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-medium">
                <th className="py-2.5 px-4">{activeDim || 'Group'}</th>
                <th className="py-2.5 px-4 text-right">Records</th>
                <th className="py-2.5 px-4 text-right">Share</th>
                <th className="py-2.5 px-4 text-right">Mean</th>
                <th className="py-2.5 px-4 text-right">vs Overall</th>
                <th className="py-2.5 px-4 text-right">Median</th>
                <th className="py-2.5 px-4 text-right">Std Dev</th>
                <th className="py-2.5 px-4 text-right">Min – Max</th>
                {metrics.tiersEnabled && <th className="py-2.5 px-4 text-right">High %</th>}
                {metrics.tiersEnabled && <th className="py-2.5 px-4 text-right">Low %</th>}
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dimGroups.map((g) => {
                const delta = metrics.avgGrade !== null ? g.avgGrade - metrics.avgGrade : 0;
                const deltaColor =
                  delta >= 0.01
                    ? 'text-[#0F766E]'
                    : delta <= -0.01
                    ? 'text-[#DC2626]'
                    : 'text-[#64748B]';
                return (
                  <tr key={g.group} className="hover:bg-[#F5F7FB]/80 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-[#142B4A]">{g.group}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1F2937]">
                      {g.count.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#64748B]">
                      {formatPct(g.pctOfTotal, 1)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#142B4A]">
                      {formatNum(g.avgGrade, 2)}
                    </td>
                    <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-medium ${deltaColor}`}>
                      {delta >= 0 ? `+${formatNum(delta, 2)}` : formatNum(delta, 2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1F2937]">
                      {formatNum(g.medianGrade, 2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#64748B]">
                      {formatNum(g.stdDev, 2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#64748B]">
                      {formatNum(g.minGrade, 1)} – {formatNum(g.maxGrade, 1)}
                    </td>
                    {metrics.tiersEnabled && (
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#0F766E]">
                        {formatPct(g.highPct, 1)}
                      </td>
                    )}
                    {metrics.tiersEnabled && (
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                          g.lowPct >= 30 ? 'text-[#DC2626] font-semibold' : 'text-[#64748B]'
                        }`}
                      >
                        {formatPct(g.lowPct, 1)}
                      </td>
                    )}
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => activeDim && onDrillThrough(activeDim, g.group)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#142B4A] cursor-pointer whitespace-nowrap"
                      >
                        Drill Through
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {dimGroups.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-[#64748B]">
                    No grouped records match the active filter context.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
