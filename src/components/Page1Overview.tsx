import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CleanRow, DatasetState, FilterState } from '../types/analytics';
import {
  buildGradeHistogram,
  computeGroupStats,
  computeSummaryMetrics,
  formatNum,
  formatPct,
  getCategorizableColumns,
  getDynamicTitle,
} from '../utils/stats';
import { KpiCard } from './KpiCard';
import { RechartsGroupTooltip, ReportPageTooltip } from './CustomTooltip';

interface Page1OverviewProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  filters: FilterState;
  showDataLabels?: boolean;
  onToggleCrossFilter: (column: string, value: string) => void;
}

const TIER_COLORS: Record<string, string> = {
  'High Performance': '#0F766E',
  'Moderate Performance': '#2563EB',
  'Low Performance': '#DC2626',
};

export const Page1Overview: React.FC<Page1OverviewProps> = ({
  dataset,
  filteredRows,
  filters,
  showDataLabels = false,
  onToggleCrossFilter,
}) => {
  const { config, profiles, hasDerivedAgeGroup } = dataset;
  const gradeCol = config.primaryGradeColumn;
  const [groupSort, setGroupSort] = useState<'avg_desc' | 'avg_asc' | 'count_desc'>('avg_desc');

  const groupableCols = useMemo(
    () => getCategorizableColumns(profiles, hasDerivedAgeGroup),
    [profiles, hasDerivedAgeGroup]
  );

  const [selectedGroupCol, setSelectedGroupCol] = useState<string>('');
  const activeGroupCol = useMemo(() => {
    if (selectedGroupCol && groupableCols.includes(selectedGroupCol)) return selectedGroupCol;
    // Prefer school, subject, department, or gender
    const preferred = profiles.find(
      (p) =>
        groupableCols.includes(p.name) &&
        ['subject', 'school', 'gender', 'period', 'parent_edu'].includes(p.semanticRole)
    );
    return preferred?.name ?? groupableCols[0] ?? '';
  }, [selectedGroupCol, groupableCols, profiles]);

  const secondaryGroupCol = useMemo(() => {
    const others = groupableCols.filter((c) => c !== activeGroupCol);
    return others[0] ?? '';
  }, [groupableCols, activeGroupCol]);

  const metrics = useMemo(
    () => computeSummaryMetrics(filteredRows, config),
    [filteredRows, config]
  );

  const histogram = useMemo(
    () => buildGradeHistogram(filteredRows, config, 10),
    [filteredRows, config]
  );

  const primaryGroupData = useMemo(() => {
    const raw = activeGroupCol ? computeGroupStats(filteredRows, activeGroupCol, config, 12) : [];
    const copy = [...raw];
    if (groupSort === 'avg_asc') copy.sort((a, b) => a.avgGrade - b.avgGrade);
    else if (groupSort === 'count_desc') copy.sort((a, b) => b.count - a.count);
    else copy.sort((a, b) => b.avgGrade - a.avgGrade);
    return copy.slice(0, 10);
  }, [filteredRows, activeGroupCol, config, groupSort]);

  const secondaryGroupData = useMemo(
    () =>
      secondaryGroupCol ? computeGroupStats(filteredRows, secondaryGroupCol, config, 8) : [],
    [filteredRows, secondaryGroupCol, config]
  );

  const donutData = useMemo(() => {
    if (!metrics.tiersEnabled || metrics.validGradeCount === 0) return [];
    return [
      {
        name: 'High Performance',
        value: metrics.highCount,
        pct: metrics.highPct,
        color: TIER_COLORS['High Performance'],
      },
      {
        name: 'Moderate Performance',
        value: metrics.modCount,
        pct: metrics.modPct,
        color: TIER_COLORS['Moderate Performance'],
      },
      {
        name: 'Low Performance',
        value: metrics.lowCount,
        pct: metrics.lowPct,
        color: TIER_COLORS['Low Performance'],
      },
    ].filter((d) => d.value > 0);
  }, [metrics]);

  const dynamicSubtitle = getDynamicTitle(
    `Primary Measure: ${gradeCol || 'Not selected'}`,
    filters
  );

  const activeTierFilter =
    filters.crossFilter?.column === '__PERFORMANCE_TIER__'
      ? filters.crossFilter.value
      : null;

  return (
    <div className="space-y-5">
      {/* Page Title Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
            ACADEMIC PERFORMANCE – EXECUTIVE OVERVIEW
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">{dynamicSubtitle}</p>
        </div>
        {metrics.tiersEnabled && (
          <div className="text-xs text-[#64748B]">{dataset.tierRuleDescription}</div>
        )}
      </div>

      {/* 6 Dynamic KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard
          label={metrics.distinctStudents !== null ? 'Total Students' : 'Total Records'}
          value={
            metrics.distinctStudents !== null
              ? metrics.distinctStudents.toLocaleString()
              : metrics.totalRecords.toLocaleString()
          }
          sublabel={
            metrics.distinctStudents !== null && dataset.hasMultipleRecordsPerStudent
              ? `${metrics.totalRecords.toLocaleString()} total records`
              : `${metrics.validGradeCount.toLocaleString()} valid grades`
          }
          tone="navy"
        />

        <KpiCard
          label="Average Academic Grade"
          value={formatNum(metrics.avgGrade, 2)}
          sublabel={`Median ${formatNum(metrics.medianGrade, 2)} · SD ${formatNum(metrics.stdDevGrade, 2)}`}
          tone="blue"
        />

        <KpiCard
          label="Highest Academic Grade"
          value={formatNum(metrics.maxGrade, 2)}
          sublabel={`Q3 (75th): ${formatNum(metrics.q3Grade, 2)}`}
          tone="teal"
        />

        <KpiCard
          label="Lowest Academic Grade"
          value={formatNum(metrics.minGrade, 2)}
          sublabel={`Q1 (25th): ${formatNum(metrics.q1Grade, 2)}`}
          tone="warning"
        />

        {metrics.tiersEnabled ? (
          <>
            <KpiCard
              label="Higher Performance"
              value={metrics.highCount.toLocaleString()}
              statusText={formatPct(metrics.highPct, 1)}
              sublabel={`≥ ${config.highThreshold} (${gradeCol})`}
              tone="teal"
              active={activeTierFilter === 'High Performance'}
              onClick={() => onToggleCrossFilter('__PERFORMANCE_TIER__', 'High Performance')}
            />
            <KpiCard
              label="Lower Performance"
              value={metrics.lowCount.toLocaleString()}
              statusText={formatPct(metrics.lowPct, 1)}
              sublabel={`< ${config.lowThreshold} · Support Watch`}
              tone="danger"
              active={activeTierFilter === 'Low Performance'}
              onClick={() => onToggleCrossFilter('__PERFORMANCE_TIER__', 'Low Performance')}
            />
          </>
        ) : (
          <>
            <KpiCard
              label="Median Grade"
              value={formatNum(metrics.medianGrade, 2)}
              sublabel="50th percentile"
              tone="navy"
            />
            <KpiCard
              label="Grade Std Deviation"
              value={formatNum(metrics.stdDevGrade, 2)}
              sublabel="Sample dispersion"
              tone="neutral"
            />
          </>
        )}
      </div>

      {/* Row 1: Grade Distribution Histogram (8 cols) + Performance Category Donut (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Overall Academic Grade Distribution ({gradeCol})
              </h2>
              <p className="text-xs text-[#64748B]">
                Frequency of records across score intervals · Mean: {formatNum(metrics.avgGrade, 2)}
              </p>
            </div>
            <span className="text-xs text-[#64748B] font-mono tabular-nums">
              n = {metrics.validGradeCount.toLocaleString()}
            </span>
          </div>

          <div className="h-[260px] w-full">
            {histogram.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
                No numeric grade data matches current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histogram} margin={{ top: 8, right: 12, left: -12, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                    height={46}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const b = payload[0].payload;
                      return (
                        <ReportPageTooltip
                          title={`Grade Interval: ${b.label}`}
                          subtitle={b.dominantTier ?? 'Distribution Bin'}
                          rows={[
                            { label: 'Records', value: b.count.toLocaleString(), emphasis: 'navy' },
                            { label: 'Share of Total', value: formatPct(b.pct, 1) },
                            { label: 'Bin Mean', value: formatNum(b.avgGrade, 2) },
                          ]}
                        />
                      );
                    }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={44}>
                    {showDataLabels && (
                      <LabelList
                        dataKey="count"
                        position="top"
                        style={{ fontSize: 10, fill: '#142B4A', fontFamily: 'JetBrains Mono' }}
                      />
                    )}
                    {histogram.map((bin, idx) => {
                      const fill =
                        bin.dominantTier === 'High Performance'
                          ? '#0F766E'
                          : bin.dominantTier === 'Low Performance'
                          ? '#DC2626'
                          : '#2563EB';
                      return <Cell key={idx} fill={fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-lg p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Performance Category Distribution
            </h2>
            <p className="text-xs text-[#64748B]">Click any slice to cross-filter dashboard</p>
          </div>

          {!metrics.tiersEnabled ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[#64748B] text-center px-4">
              Performance categories are currently disabled in Dataset Preparation.
            </div>
          ) : donutData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[#64748B]">
              No records in current filter selection.
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between">
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      onClick={(entry) => {
                        if (entry?.name) {
                          onToggleCrossFilter('__PERFORMANCE_TIER__', String(entry.name));
                        }
                      }}
                      className="cursor-pointer"
                    >
                      {donutData.map((d) => {
                        const isDimmed = activeTierFilter && activeTierFilter !== d.name;
                        return (
                          <Cell
                            key={d.name}
                            fill={d.color}
                            opacity={isDimmed ? 0.35 : 1}
                            stroke="#FFFFFF"
                            strokeWidth={2}
                          />
                        );
                      })}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload[0].payload;
                        return (
                          <ReportPageTooltip
                            title={item.name}
                            subtitle="Performance Category"
                            rows={[
                              {
                                label: 'Records',
                                value: item.value.toLocaleString(),
                                emphasis: 'navy',
                              },
                              { label: 'Share', value: formatPct(item.pct, 1) },
                            ]}
                            footerNote="Click slice to cross-filter"
                          />
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                {donutData.map((d) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => onToggleCrossFilter('__PERFORMANCE_TIER__', d.name)}
                    className={`w-full flex items-center justify-between text-xs py-1 px-1.5 rounded hover:bg-[#F5F7FB] cursor-pointer transition-colors ${
                      activeTierFilter === d.name ? 'bg-[#EFF6FF] font-semibold' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2 text-[#1F2937]">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: d.color }}
                      />
                      <span>{d.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#142B4A]">
                      {d.value.toLocaleString()}{' '}
                      <span className="text-[#64748B]">({formatPct(d.pct, 1)})</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Average Grade by Group + Secondary Academic Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Average {gradeCol} by {activeGroupCol || 'Student Group'}
              </h2>
              <p className="text-xs text-[#64748B]">
                Dashed line indicates filtered overall average ({formatNum(metrics.avgGrade, 2)})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={groupSort}
                onChange={(e) =>
                  setGroupSort(e.target.value as 'avg_desc' | 'avg_asc' | 'count_desc')
                }
                aria-label="Sort bars"
                className="h-8 px-2.5 rounded border border-slate-200 bg-white text-xs text-[#1F2937]"
              >
                <option value="avg_desc">Sort: Highest Avg</option>
                <option value="avg_asc">Sort: Lowest Avg</option>
                <option value="count_desc">Sort: Most Records</option>
              </select>

              {groupableCols.length > 1 && (
                <select
                  value={activeGroupCol}
                  onChange={(e) => setSelectedGroupCol(e.target.value)}
                  aria-label="Select grouping dimension"
                  className="h-8 px-2.5 rounded border border-slate-200 bg-white text-xs text-[#1F2937]"
                >
                  {groupableCols.map((c) => (
                    <option key={c} value={c}>
                      Group by: {c}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="h-[260px] w-full">
            {primaryGroupData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
                No categorical group column available in dataset.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={primaryGroupData}
                  layout="vertical"
                  margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis
                    type="category"
                    dataKey="group"
                    width={110}
                    tick={{ fontSize: 11, fill: '#1F2937' }}
                    tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)}
                  />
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
                      x={metrics.avgGrade}
                      stroke="#142B4A"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                  )}
                  <Bar
                    dataKey="avgGrade"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={26}
                    className="cursor-pointer"
                    onClick={(data) => {
                      const grp = (data as { payload?: { group?: string } })?.payload?.group;
                      if (grp && activeGroupCol) {
                        onToggleCrossFilter(activeGroupCol, String(grp));
                      }
                    }}
                  >
                    {showDataLabels && (
                      <LabelList
                        dataKey="avgGrade"
                        position="right"
                        formatter={(v: unknown) =>
                          typeof v === 'number' ? v.toFixed(1) : ''
                        }
                        style={{ fontSize: 10, fill: '#142B4A', fontFamily: 'JetBrains Mono' }}
                      />
                    )}
                    {primaryGroupData.map((entry) => {
                      const isActive =
                        filters.crossFilter?.column === activeGroupCol &&
                        filters.crossFilter.value === entry.group;
                      const isDimmed =
                        filters.crossFilter?.column === activeGroupCol && !isActive;
                      const fill = isActive
                        ? '#142B4A'
                        : metrics.avgGrade !== null && entry.avgGrade >= metrics.avgGrade
                        ? '#2563EB'
                        : '#64748B';
                      return (
                        <Cell key={entry.group} fill={fill} opacity={isDimmed ? 0.35 : 1} />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#142B4A]">
              {secondaryGroupCol
                ? `Academic Performance Comparison by ${secondaryGroupCol}`
                : 'Quartile & Spread Benchmark'}
            </h2>
            <p className="text-xs text-[#64748B]">
              {secondaryGroupCol
                ? 'Comparing group mean vs median academic grade'
                : 'Distribution percentiles across filtered records'}
            </p>
          </div>

          {secondaryGroupCol && secondaryGroupData.length > 0 ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={secondaryGroupData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="group"
                    tick={{ fontSize: 11, fill: '#1F2937' }}
                    tickFormatter={(v: string) => (v.length > 10 ? `${v.slice(0, 9)}…` : v)}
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
                  <Bar
                    dataKey="avgGrade"
                    name="Mean Grade"
                    fill="#142B4A"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                    className="cursor-pointer"
                    onClick={(data) => {
                      const grp = (data as { payload?: { group?: string } })?.payload?.group;
                      if (grp) onToggleCrossFilter(secondaryGroupCol, String(grp));
                    }}
                  />
                  <Bar
                    dataKey="medianGrade"
                    name="Median Grade"
                    fill="#0F766E"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                    className="cursor-pointer"
                    onClick={(data) => {
                      const grp = (data as { payload?: { group?: string } })?.payload?.group;
                      if (grp) onToggleCrossFilter(secondaryGroupCol, String(grp));
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              {[
                { label: 'Maximum Grade', val: metrics.maxGrade },
                { label: '75th Percentile (Q3)', val: metrics.q3Grade },
                { label: 'Median (50th Percentile)', val: metrics.medianGrade },
                { label: 'Mean Average', val: metrics.avgGrade },
                { label: '25th Percentile (Q1)', val: metrics.q1Grade },
                { label: 'Minimum Grade', val: metrics.minGrade },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between py-1.5 border-b border-slate-100 text-xs"
                >
                  <span className="text-[#64748B]">{item.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-[#142B4A]">
                    {formatNum(item.val, 2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
