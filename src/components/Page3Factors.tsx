import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CleanRow, DatasetState, FilterState } from '../types/analytics';
import {
  computeCorrelationPair,
  computeGroupStats,
  computeSummaryMetrics,
  describeCorrelationStrength,
  formatNum,
  getCategorizableColumns,
  getDynamicTitle,
} from '../utils/stats';
import { CorrelationHeatmap } from './CorrelationHeatmap';
import { RechartsGroupTooltip, ReportPageTooltip } from './CustomTooltip';

interface Page3FactorsProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  filters: FilterState;
  onToggleCrossFilter: (column: string, value: string) => void;
}

interface ScatterWithTrendProps {
  rows: CleanRow[];
  xCol: string;
  yCol: string;
  title: string;
}

const ScatterWithTrend: React.FC<ScatterWithTrendProps> = ({ rows, xCol, yCol, title }) => {
  const { points, trendPoints, stats } = useMemo(() => {
    const rawPts: Array<{ x: number; y: number }> = [];
    for (const r of rows) {
      const xv = r[xCol];
      const yv = r[yCol];
      if (
        typeof xv === 'number' &&
        Number.isFinite(xv) &&
        typeof yv === 'number' &&
        Number.isFinite(yv)
      ) {
        rawPts.push({ x: xv, y: yv });
      }
    }

    const pair = computeCorrelationPair(rows, xCol, yCol);

    // Sample cleanly if very large dataset to preserve 60fps chart interactivity
    const maxPts = 500;
    const stride = rawPts.length > maxPts ? Math.ceil(rawPts.length / maxPts) : 1;
    const sampled = rawPts.filter((_, i) => i % stride === 0);

    let trend: Array<{ x: number; trendY: number }> = [];
    if (rawPts.length >= 3 && pair.slope !== null && pair.intercept !== null) {
      const xs = rawPts.map((p) => p.x);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      if (minX !== maxX) {
        trend = [
          { x: minX, trendY: pair.slope * minX + pair.intercept },
          { x: maxX, trendY: pair.slope * maxX + pair.intercept },
        ];
      }
    }

    return { points: sampled, trendPoints: trend, stats: pair };
  }, [rows, xCol, yCol]);

  const combinedData = useMemo(() => {
    return [
      ...points.map((p) => ({ x: p.x, y: p.y })),
      ...trendPoints.map((t) => ({ x: t.x, trendY: t.trendY })),
    ];
  }, [points, trendPoints]);

  return (
    <div className="bg-white border border-slate-200/90 rounded-lg p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#142B4A]">{title}</h3>
          <p className="text-xs text-[#64748B]">
            {describeCorrelationStrength(stats.r)} · Observed correlation only
          </p>
        </div>
        <div className="text-right font-mono tabular-nums text-xs">
          <span className="font-semibold text-[#142B4A]">
            r = {stats.r !== null ? stats.r.toFixed(3) : '—'}
          </span>
          <span className="text-[#64748B] ml-2">
            R² = {stats.rSquared !== null ? `${(stats.rSquared * 100).toFixed(1)}%` : '—'}
          </span>
        </div>
      </div>

      <div className="h-[240px] w-full">
        {points.length < 3 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
            Insufficient paired numeric values ({points.length}) under current filters.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={combinedData} margin={{ top: 8, right: 16, left: -8, bottom: 18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                type="number"
                dataKey="x"
                name={xCol}
                domain={['auto', 'auto']}
                tick={{ fontSize: 11, fill: '#64748B' }}
                label={{
                  value: xCol,
                  position: 'insideBottom',
                  offset: -10,
                  fontSize: 11,
                  fill: '#64748B',
                }}
              />
              <YAxis
                type="number"
                dataKey="y"
                name={yCol}
                domain={['auto', 'auto']}
                tick={{ fontSize: 11, fill: '#64748B' }}
              />
              <Tooltip
                cursor={{ strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload;
                  if (pt.y === undefined) return null;
                  return (
                    <ReportPageTooltip
                      title="Record Observation"
                      subtitle={`${xCol} vs ${yCol}`}
                      rows={[
                        { label: xCol, value: formatNum(pt.x, 2) },
                        { label: yCol, value: formatNum(pt.y, 2), emphasis: 'navy' },
                        {
                          label: 'Pearson r',
                          value: stats.r !== null ? stats.r.toFixed(3) : '—',
                        },
                      ]}
                    />
                  );
                }}
              />
              <Scatter
                name="Records"
                dataKey="y"
                fill="#2563EB"
                fillOpacity={0.55}
                isAnimationActive={false}
              />
              {trendPoints.length === 2 && (
                <Line
                  dataKey="trendY"
                  stroke="#142B4A"
                  strokeWidth={2}
                  dot={false}
                  activeDot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};

export const Page3Factors: React.FC<Page3FactorsProps> = ({
  dataset,
  filteredRows,
  filters,
  onToggleCrossFilter,
}) => {
  const { config, profiles, hasDerivedAgeGroup } = dataset;
  const gradeCol = config.primaryGradeColumn;

  const numericCols = useMemo(
    () =>
      profiles
        .filter((p) => p.included && p.kind === 'numeric' && p.semanticRole !== 'student_id')
        .map((p) => p.name),
    [profiles]
  );

  const predictorNumericCols = useMemo(
    () => numericCols.filter((c) => c !== gradeCol),
    [numericCols, gradeCol]
  );

  // Rank numeric predictors by semantic priority (study_time, attendance, previous_grade) then |r|
  const rankedPredictors = useMemo(() => {
    const withCorr = predictorNumericCols.map((col) => {
      const profile = profiles.find((p) => p.name === col);
      const pair = computeCorrelationPair(filteredRows, col, gradeCol);
      const priorityBoost =
        profile && ['study_time', 'attendance', 'previous_grade'].includes(profile.semanticRole)
          ? 1
          : 0;
      return {
        col,
        role: profile?.semanticRole ?? 'other',
        r: pair.r,
        absR: pair.r !== null ? Math.abs(pair.r) : -1,
        priorityBoost,
      };
    });
    return withCorr.sort((a, b) => b.priorityBoost - a.priorityBoost || b.absR - a.absR);
  }, [predictorNumericCols, profiles, filteredRows, gradeCol]);

  const [focusedPair, setFocusedPair] = useState<{ colX: string; colY: string } | null>(null);

  const primaryScatterX = focusedPair?.colX ?? rankedPredictors[0]?.col ?? null;
  const primaryScatterY = focusedPair?.colY ?? gradeCol;

  const secondaryScatterX = useMemo(() => {
    const candidate = rankedPredictors.find((p) => p.col !== primaryScatterX);
    return candidate?.col ?? null;
  }, [rankedPredictors, primaryScatterX]);

  // Categorical background factors (e.g. parental education, internet access, family background)
  const factorCategories = useMemo(() => {
    const allCats = getCategorizableColumns(profiles, hasDerivedAgeGroup);
    const prioritized = profiles
      .filter(
        (p) =>
          allCats.includes(p.name) &&
          ['parent_edu', 'internet', 'gender', 'school', 'subject'].includes(p.semanticRole)
      )
      .map((p) => p.name);
    const remaining = allCats.filter((c) => !prioritized.includes(c));
    return [...prioritized, ...remaining];
  }, [profiles, hasDerivedAgeGroup]);

  const [selectedFactorCat, setSelectedFactorCat] = useState<string>('');
  const activeFactorCat =
    selectedFactorCat && factorCategories.includes(selectedFactorCat)
      ? selectedFactorCat
      : factorCategories[0] ?? '';

  const metrics = useMemo(
    () => computeSummaryMetrics(filteredRows, config),
    [filteredRows, config]
  );

  const catGroupStats = useMemo(
    () =>
      activeFactorCat ? computeGroupStats(filteredRows, activeFactorCat, config, 10) : [],
    [filteredRows, activeFactorCat, config]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
            FACTORS ASSOCIATED WITH STUDENT PERFORMANCE
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {getDynamicTitle(
              `Observed Statistical Relationships with ${gradeCol} (Association ≠ Causation)`,
              filters
            )}
          </p>
        </div>
        <span className="text-xs text-[#64748B] font-mono tabular-nums">
          {predictorNumericCols.length} numeric predictor{predictorNumericCols.length === 1 ? '' : 's'} detected
        </span>
      </div>

      {/* Row 1: Correlation Matrix Heatmap */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-[#142B4A]">
              Numeric Variable Correlation Matrix (Pearson r)
            </h2>
            <p className="text-xs text-[#64748B]">
              Computed strictly from numeric columns present in your dataset. Click any off-diagonal
              cell to inspect its scatter plot below.
            </p>
          </div>
          {focusedPair && (
            <button
              type="button"
              onClick={() => setFocusedPair(null)}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              Reset pair selection
            </button>
          )}
        </div>

        <CorrelationHeatmap
          rows={filteredRows}
          numericColumns={numericCols}
          primaryGradeColumn={gradeCol}
          selectedPair={focusedPair}
          onSelectPair={(colX, colY) => setFocusedPair({ colX, colY })}
        />
      </div>

      {/* Row 2: Dynamic Scatter Plots (ONLY for numeric variables actually present in dataset) */}
      {primaryScatterX ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            {predictorNumericCols.length > 1 && (
              <div className="mb-2 flex items-center justify-end gap-2">
                <label htmlFor="scatter-x-select" className="text-xs text-[#64748B]">
                  X-Axis Factor:
                </label>
                <select
                  id="scatter-x-select"
                  value={primaryScatterX}
                  onChange={(e) => setFocusedPair({ colX: e.target.value, colY: gradeCol })}
                  className="h-7 px-2.5 rounded border border-slate-200 bg-white text-xs text-[#142B4A]"
                >
                  {predictorNumericCols.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <ScatterWithTrend
              rows={filteredRows}
              xCol={primaryScatterX}
              yCol={primaryScatterY}
              title={`${primaryScatterX} vs ${primaryScatterY}`}
            />
          </div>

          {secondaryScatterX ? (
            <div className={predictorNumericCols.length > 1 ? 'lg:pt-9' : ''}>
              <ScatterWithTrend
                rows={filteredRows}
                xCol={secondaryScatterX}
                yCol={gradeCol}
                title={`${secondaryScatterX} vs ${gradeCol}`}
              />
            </div>
          ) : (
            <div className="bg-white border border-slate-200/90 rounded-lg p-5 flex flex-col justify-center">
              <h3 className="text-sm font-semibold text-[#142B4A]">
                Additional Numeric Predictors Not Present
              </h3>
              <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
                Your uploaded dataset contains one numeric predictor ({primaryScatterX}) alongside{' '}
                {gradeCol}. Additional scatter visuals (such as Study Time or Attendance) are
                intentionally omitted because those fields do not exist in your file.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-[#142B4A]">
            No Additional Numeric Predictors Found
          </h3>
          <p className="mt-1 text-xs text-[#64748B]">
            Only one numeric field ({gradeCol}) exists in the dataset, so numeric scatter plots are
            excluded. Use the categorical factor comparison below to examine group-level
            associations.
          </p>
        </div>
      )}

      {/* Row 3: Categorical Factor Group-wise Average Grade Comparison */}
      {activeFactorCat && (
        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Average {gradeCol} by Background Factor: {activeFactorCat}
              </h2>
              <p className="text-xs text-[#64748B]">
                Comparing group averages against the overall mean ({formatNum(metrics.avgGrade, 2)})
              </p>
            </div>

            {factorCategories.length > 1 && (
              <select
                value={activeFactorCat}
                onChange={(e) => setSelectedFactorCat(e.target.value)}
                aria-label="Select categorical factor"
                className="h-8 px-2.5 rounded border border-slate-200 bg-white text-xs text-[#1F2937]"
              >
                {factorCategories.map((c) => (
                  <option key={c} value={c}>
                    Factor: {c}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={catGroupStats}
                margin={{ top: 8, right: 20, left: -8, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="group"
                  tick={{ fontSize: 11, fill: '#1F2937' }}
                  tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)}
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
                  maxBarSize={44}
                  className="cursor-pointer"
                  onClick={(d) => {
                    const grp = (d as { payload?: { group?: string } })?.payload?.group;
                    if (grp) onToggleCrossFilter(activeFactorCat, String(grp));
                  }}
                >
                  {catGroupStats.map((g) => (
                    <Cell
                      key={g.group}
                      fill={
                        metrics.avgGrade !== null && g.avgGrade >= metrics.avgGrade
                          ? '#0F766E'
                          : '#2563EB'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
