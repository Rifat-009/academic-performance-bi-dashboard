import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight } from 'lucide-react';
import type { CleanRow, DatasetState, FilterState } from '../types/analytics';
import { DERIVED_AGE_GROUP_COL } from '../utils/datasetEngine';
import {
  computeGroupStats,
  computeSummaryMetrics,
  formatNum,
  formatPct,
  getCategorizableColumns,
  getDynamicTitle,
} from '../utils/stats';
import { RechartsGroupTooltip, ReportPageTooltip } from './CustomTooltip';

interface Page4GroupsProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  filters: FilterState;
  onToggleCrossFilter: (column: string, value: string) => void;
  onDrillThrough: (column: string, value: string) => void;
}

const DEMOGRAPHIC_COLORS = ['#142B4A', '#2563EB', '#0F766E', '#60A5FA', '#F59E0B', '#64748B'];

export const Page4Groups: React.FC<Page4GroupsProps> = ({
  dataset,
  filteredRows,
  filters,
  onToggleCrossFilter,
  onDrillThrough,
}) => {
  const { config, profiles, hasDerivedAgeGroup } = dataset;
  const gradeCol = config.primaryGradeColumn;

  const allGroupCols = useMemo(
    () => getCategorizableColumns(profiles, hasDerivedAgeGroup),
    [profiles, hasDerivedAgeGroup]
  );

  const genderCol = useMemo(
    () => profiles.find((p) => allGroupCols.includes(p.name) && p.semanticRole === 'gender')?.name ?? null,
    [profiles, allGroupCols]
  );

  const ageGroupCol = useMemo(() => {
    if (hasDerivedAgeGroup) return DERIVED_AGE_GROUP_COL;
    const rawAgeCat = profiles.find(
      (p) => allGroupCols.includes(p.name) && p.semanticRole === 'age'
    );
    return rawAgeCat?.name ?? null;
  }, [profiles, allGroupCols, hasDerivedAgeGroup]);

  const schoolCol = useMemo(
    () => profiles.find((p) => allGroupCols.includes(p.name) && p.semanticRole === 'school')?.name ?? null,
    [profiles, allGroupCols]
  );

  // Pick up to 3 distinct real dimensions for the page
  const primaryProfileCol = genderCol ?? allGroupCols[0] ?? null;
  const secondProfileCol =
    ageGroupCol && ageGroupCol !== primaryProfileCol
      ? ageGroupCol
      : allGroupCols.find((c) => c !== primaryProfileCol) ?? null;

  const [customCompareCol, setCustomCompareCol] = useState<string>('');
  const thirdProfileCol = useMemo(() => {
    if (customCompareCol && allGroupCols.includes(customCompareCol)) return customCompareCol;
    if (schoolCol && schoolCol !== primaryProfileCol && schoolCol !== secondProfileCol) {
      return schoolCol;
    }
    return (
      allGroupCols.find((c) => c !== primaryProfileCol && c !== secondProfileCol) ??
      primaryProfileCol
    );
  }, [customCompareCol, allGroupCols, schoolCol, primaryProfileCol, secondProfileCol]);

  const metrics = useMemo(
    () => computeSummaryMetrics(filteredRows, config),
    [filteredRows, config]
  );

  const primaryStats = useMemo(
    () => (primaryProfileCol ? computeGroupStats(filteredRows, primaryProfileCol, config, 10) : []),
    [filteredRows, primaryProfileCol, config]
  );

  const secondStats = useMemo(
    () => (secondProfileCol ? computeGroupStats(filteredRows, secondProfileCol, config, 10) : []),
    [filteredRows, secondProfileCol, config]
  );

  const thirdStats = useMemo(
    () => (thirdProfileCol ? computeGroupStats(filteredRows, thirdProfileCol, config, 12) : []),
    [filteredRows, thirdProfileCol, config]
  );

  if (allGroupCols.length === 0) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-lg p-8 text-center">
        <h1 className="text-lg font-bold text-[#142B4A]">
          STUDENT PROFILE AND PERFORMANCE COMPARISON
        </h1>
        <p className="mt-2 text-xs text-[#64748B] max-w-md mx-auto">
          No categorical demographic or group columns (such as Gender, Age, School, or Course) were
          found in the uploaded dataset.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
          STUDENT PROFILE AND PERFORMANCE COMPARISON
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          {getDynamicTitle(
            `Demographic Composition & Group-Wise ${gradeCol} Outcomes`,
            filters
          )}
        </p>
      </div>

      {/* Row 1: Primary Demographic Distribution Donut + Primary Group Avg Grade Bar */}
      {primaryProfileCol && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-lg p-5 flex flex-col">
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Student Distribution by {primaryProfileCol}
              </h2>
              <p className="text-xs text-[#64748B]">
                Share of records across {primaryProfileCol} groups · Click slice to cross-filter
              </p>
            </div>

            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={primaryStats}
                    dataKey="count"
                    nameKey="group"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={78}
                    paddingAngle={2}
                    onClick={(d) => {
                      const grp = (d as { payload?: { group?: string } })?.payload?.group ?? d?.name;
                      if (grp) onToggleCrossFilter(primaryProfileCol, String(grp));
                    }}
                    className="cursor-pointer"
                  >
                    {primaryStats.map((g, i) => (
                      <Cell
                        key={g.group}
                        fill={DEMOGRAPHIC_COLORS[i % DEMOGRAPHIC_COLORS.length]}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    content={
                      <RechartsGroupTooltip
                        gradeLabel={gradeCol}
                        tiersEnabled={metrics.tiersEnabled}
                      />
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-2 pt-2 border-t border-slate-100 space-y-1.5">
              {primaryStats.slice(0, 6).map((g, i) => (
                <div
                  key={g.group}
                  className="flex items-center justify-between text-xs py-0.5"
                >
                  <button
                    type="button"
                    onClick={() => onToggleCrossFilter(primaryProfileCol, g.group)}
                    className="flex items-center gap-2 text-[#1F2937] hover:text-[#2563EB] cursor-pointer truncate"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: DEMOGRAPHIC_COLORS[i % DEMOGRAPHIC_COLORS.length] }}
                    />
                    <span className="truncate">{g.group}</span>
                  </button>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono tabular-nums text-[#142B4A]">
                      {g.count.toLocaleString()}{' '}
                      <span className="text-[#64748B]">({formatPct(g.pctOfTotal, 1)})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onDrillThrough(primaryProfileCol, g.group)}
                      className="text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Drill
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-lg p-5">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Average {gradeCol} by {primaryProfileCol}
              </h2>
              <p className="text-xs text-[#64748B]">
                Dashed benchmark indicates filtered overall average ({formatNum(metrics.avgGrade, 2)})
              </p>
            </div>

            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={primaryStats}
                  margin={{ top: 8, right: 20, left: -10, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="group"
                    tick={{ fontSize: 11, fill: '#1F2937' }}
                    tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)}
                  />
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
                    name={`Mean ${gradeCol}`}
                    fill="#2563EB"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                    className="cursor-pointer"
                    onClick={(d) => {
                      const grp = (d as { payload?: { group?: string } })?.payload?.group;
                      if (grp) onToggleCrossFilter(primaryProfileCol, String(grp));
                    }}
                  />
                  <Bar
                    dataKey="medianGrade"
                    name={`Median ${gradeCol}`}
                    fill="#0F766E"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                    className="cursor-pointer"
                    onClick={(d) => {
                      const grp = (d as { payload?: { group?: string } })?.payload?.group;
                      if (grp) onToggleCrossFilter(primaryProfileCol, String(grp));
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Row 2: Secondary Demographic (Age Group or Next Dimension) + Third Group Performance Tier Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {secondProfileCol && (
          <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-lg p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-[#142B4A]">
                  Average {gradeCol} by {secondProfileCol}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {secondProfileCol === DERIVED_AGE_GROUP_COL
                    ? 'Derived automatically from numeric Age column'
                    : `Group-level academic comparison across ${secondProfileCol}`}
                </p>
              </div>
            </div>

            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={secondStats}
                  margin={{ top: 8, right: 16, left: -10, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="group"
                    tick={{ fontSize: 11, fill: '#1F2937' }}
                    tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)}
                  />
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
                    radius={[4, 4, 0, 0]}
                    maxBarSize={38}
                    className="cursor-pointer"
                    onClick={(d) => {
                      const grp = (d as { payload?: { group?: string } })?.payload?.group;
                      if (grp) onToggleCrossFilter(secondProfileCol, String(grp));
                    }}
                  >
                    {secondStats.map((g) => (
                      <Cell
                        key={g.group}
                        fill={
                          metrics.avgGrade !== null && g.avgGrade >= metrics.avgGrade
                            ? '#142B4A'
                            : '#60A5FA'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {thirdProfileCol && (
          <div
            className={`${
              secondProfileCol ? 'lg:col-span-6' : 'lg:col-span-12'
            } bg-white border border-slate-200/90 rounded-lg p-5`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-[#142B4A]">
                  Performance Tier Composition by {thirdProfileCol}
                </h2>
                <p className="text-xs text-[#64748B]">
                  High, Moderate, and Low category proportions per group
                </p>
              </div>

              {allGroupCols.length > 1 && (
                <select
                  value={thirdProfileCol}
                  onChange={(e) => setCustomCompareCol(e.target.value)}
                  aria-label="Select comparison dimension"
                  className="h-8 px-2.5 rounded border border-slate-200 bg-white text-xs text-[#1F2937]"
                >
                  {allGroupCols.map((c) => (
                    <option key={c} value={c}>
                      Compare: {c}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {metrics.tiersEnabled ? (
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={thirdStats.slice(0, 8)}
                    margin={{ top: 8, right: 16, left: -12, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="group"
                      tick={{ fontSize: 11, fill: '#1F2937' }}
                      tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const g = payload[0].payload;
                        return (
                          <ReportPageTooltip
                            title={g.group}
                            subtitle={`Records: ${g.count.toLocaleString()}`}
                            rows={[
                              { label: 'High Performance', value: formatPct(g.highPct, 1), emphasis: 'teal' },
                              { label: 'Moderate', value: formatPct(g.modPct, 1), emphasis: 'navy' },
                              { label: 'Low Performance', value: formatPct(g.lowPct, 1), emphasis: 'danger' },
                              { label: `Mean ${gradeCol}`, value: formatNum(g.avgGrade, 2) },
                            ]}
                          />
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="highPct" stackId="a" name="High %" fill="#0F766E" maxBarSize={34} />
                    <Bar dataKey="modPct" stackId="a" name="Moderate %" fill="#2563EB" maxBarSize={34} />
                    <Bar
                      dataKey="lowPct"
                      stackId="a"
                      name="Low %"
                      fill="#DC2626"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={34}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-xs text-[#64748B]">
                Enable performance thresholds in Dataset Preparation to view tier proportions.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quick Drill-Through Directory */}
      {thirdProfileCol && thirdStats.length > 0 && (
        <div className="bg-white border border-slate-200/90 rounded-lg p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-[#142B4A]">
              Drill-Through Directory ({thirdProfileCol})
            </span>
            <span className="text-[11px] text-[#64748B]">
              Inspect detailed distribution &amp; privacy-safe records for any cohort
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {thirdStats.slice(0, 12).map((g) => (
              <button
                key={g.group}
                type="button"
                onClick={() => onDrillThrough(thirdProfileCol, g.group)}
                className="text-left p-2.5 rounded-md border border-slate-200 hover:border-[#2563EB] hover:bg-[#F8FBFF] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#142B4A] truncate">{g.group}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                </div>
                <div className="mt-1 text-[11px] font-mono tabular-nums text-[#64748B]">
                  Avg {formatNum(g.avgGrade, 2)} · n={g.count}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
