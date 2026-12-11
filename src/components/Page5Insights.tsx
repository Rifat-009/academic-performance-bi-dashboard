import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, SlidersHorizontal } from 'lucide-react';
import type { CleanRow, CleaningConfig, DatasetState, FilterState } from '../types/analytics';
import {
  computeCorrelationPair,
  computeGroupStats,
  computeSummaryMetrics,
  describeCorrelationStrength,
  formatNum,
  formatPct,
  getCategorizableColumns,
  getDynamicTitle,
} from '../utils/stats';
import { KpiCard } from './KpiCard';

interface Page5InsightsProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  filters: FilterState;
  onDrillThrough: (column: string, value: string) => void;
  onApplyThresholds?: (highThreshold: number, lowThreshold: number) => void;
}

interface CohortHighlight {
  column: string;
  group: string;
  avgGrade: number;
  count: number;
  lowPct: number;
  highPct: number;
}

export const Page5Insights: React.FC<Page5InsightsProps> = ({
  dataset,
  filteredRows,
  filters,
  onDrillThrough,
  onApplyThresholds,
}) => {
  const { config, profiles, hasDerivedAgeGroup } = dataset;
  const gradeCol = config.primaryGradeColumn;

  const [simHigh, setSimHigh] = useState<number>(config.highThreshold);
  const [simLow, setSimLow] = useState<number>(config.lowThreshold);

  useEffect(() => {
    setSimHigh(config.highThreshold);
    setSimLow(config.lowThreshold);
  }, [config.highThreshold, config.lowThreshold]);

  const metrics = useMemo(
    () => computeSummaryMetrics(filteredRows, config),
    [filteredRows, config]
  );

  const simulatedMetrics = useMemo(() => {
    const simConfig: CleaningConfig = {
      ...config,
      performanceTierMode: 'custom',
      highThreshold: simHigh,
      lowThreshold: simLow,
    };
    return computeSummaryMetrics(filteredRows, simConfig);
  }, [filteredRows, config, simHigh, simLow]);

  const gradeMin = metrics.minGrade ?? 0;
  const gradeMax = metrics.maxGrade ?? 100;
  const sliderStep = gradeMax - gradeMin <= 10 ? 0.1 : 1;
  const simChanged =
    Math.abs(simHigh - config.highThreshold) > 0.001 ||
    Math.abs(simLow - config.lowThreshold) > 0.001;

  // Compute real group highlights across all categorizable columns (min n=3 to avoid 1-row noise)
  const { topGroup, bottomGroup, highestSupportGroup, allGroupBenchmarks } = useMemo(() => {
    const cols = getCategorizableColumns(profiles, hasDerivedAgeGroup);
    const candidates: CohortHighlight[] = [];

    for (const col of cols) {
      const stats = computeGroupStats(filteredRows, col, config, 20);
      if (stats.length < 2) continue;
      for (const s of stats) {
        if (s.count >= 3) {
          candidates.push({
            column: col,
            group: s.group,
            avgGrade: s.avgGrade,
            count: s.count,
            lowPct: s.lowPct,
            highPct: s.highPct,
          });
        }
      }
    }

    const sortedByAvg = [...candidates].sort((a, b) => b.avgGrade - a.avgGrade);
    const sortedByLowShare = [...candidates].sort(
      (a, b) => b.lowPct - a.lowPct || a.avgGrade - b.avgGrade
    );

    return {
      topGroup: sortedByAvg[0] ?? null,
      bottomGroup: sortedByAvg[sortedByAvg.length - 1] ?? null,
      highestSupportGroup: sortedByLowShare[0] ?? null,
      allGroupBenchmarks: sortedByAvg,
    };
  }, [filteredRows, profiles, hasDerivedAgeGroup, config]);

  // Strongest observed numeric association with primary grade
  const strongestAssociation = useMemo(() => {
    const numCols = profiles
      .filter(
        (p) =>
          p.included &&
          p.kind === 'numeric' &&
          p.name !== gradeCol &&
          p.semanticRole !== 'student_id'
      )
      .map((p) => p.name);

    const pairs = numCols
      .map((col) => computeCorrelationPair(filteredRows, col, gradeCol))
      .filter((p) => p.r !== null && p.n >= 5)
      .sort((a, b) => Math.abs(b.r!) - Math.abs(a.r!));

    return pairs[0] ?? null;
  }, [profiles, filteredRows, gradeCol]);

  // Build concise, 100% data-backed institutional action items (no fabricated recommendations)
  const dataActions = useMemo(() => {
    const items: Array<{ title: string; detail: string; metric: string }> = [];

    if (metrics.tiersEnabled && metrics.lowCount > 0) {
      items.push({
        title: 'Targeted Academic Support Cohort',
        detail: `Prioritize advising and structured tutoring for the ${metrics.lowCount.toLocaleString()} ${
          metrics.distinctStudents !== null ? 'records' : 'records'
        } currently scoring below ${config.lowThreshold} in ${gradeCol}.`,
        metric: `${formatPct(metrics.lowPct, 1)} of filtered total`,
      });
    }

    if (highestSupportGroup && metrics.tiersEnabled && highestSupportGroup.lowPct > 0) {
      items.push({
        title: `Focus Intervention on ${highestSupportGroup.column}: ${highestSupportGroup.group}`,
        detail: `This cohort exhibits the highest concentration of lower-tier outcomes (mean ${formatNum(
          highestSupportGroup.avgGrade,
          2
        )} across ${highestSupportGroup.count.toLocaleString()} records).`,
        metric: `${formatPct(highestSupportGroup.lowPct, 1)} in Low Tier`,
      });
    } else if (bottomGroup && metrics.avgGrade !== null) {
      const gap = metrics.avgGrade - bottomGroup.avgGrade;
      items.push({
        title: `Review Performance Gap in ${bottomGroup.column}: ${bottomGroup.group}`,
        detail: `Mean ${gradeCol} (${formatNum(bottomGroup.avgGrade, 2)}) trails the overall filtered average by ${formatNum(
          gap,
          2
        )} points across ${bottomGroup.count.toLocaleString()} records.`,
        metric: `-${formatNum(gap, 2)} vs overall mean`,
      });
    }

    if (strongestAssociation && strongestAssociation.r !== null && Math.abs(strongestAssociation.r) >= 0.2) {
      const dir = strongestAssociation.r > 0 ? 'higher' : 'lower';
      items.push({
        title: `Monitor ${strongestAssociation.colX} as an Early-Warning Signal`,
        detail: `Observed data shows a ${describeCorrelationStrength(
          strongestAssociation.r
        ).toLowerCase()} where ${dir} ${strongestAssociation.colX} co-occurs with higher ${gradeCol} (correlation does not imply causation).`,
        metric: `r = ${strongestAssociation.r.toFixed(2)} (n=${strongestAssociation.n})`,
      });
    }

    if (topGroup && bottomGroup && topGroup.group !== bottomGroup.group) {
      items.push({
        title: `Benchmark Practices from ${topGroup.column}: ${topGroup.group}`,
        detail: `Examine instructional or cohort practices in this highest-averaging group (mean ${formatNum(
          topGroup.avgGrade,
          2
        )}, n=${topGroup.count}) for transferable support strategies.`,
        metric: `Top cohort mean ${formatNum(topGroup.avgGrade, 2)}`,
      });
    }

    return items.slice(0, 4);
  }, [metrics, config, gradeCol, highestSupportGroup, bottomGroup, topGroup, strongestAssociation]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
          ACADEMIC INSIGHTS AND PERFORMANCE MONITORING
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          {getDynamicTitle(
            'Dynamically Calculated Findings & Support Priorities from Active Dataset',
            filters
          )}
        </p>
      </div>

      {/* Row 1: Dynamic Insight KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Overall Average Performance"
          value={formatNum(metrics.avgGrade, 2)}
          sublabel={`Median ${formatNum(metrics.medianGrade, 2)} · SD ${formatNum(metrics.stdDevGrade, 2)}`}
          tone="navy"
        />

        <KpiCard
          label="Highest-Performing Group"
          value={topGroup ? topGroup.group : '—'}
          statusText={topGroup ? formatNum(topGroup.avgGrade, 2) : undefined}
          sublabel={
            topGroup
              ? `${topGroup.column} · n=${topGroup.count.toLocaleString()}`
              : 'Requires categorical group (n≥3)'
          }
          tone="teal"
          onClick={topGroup ? () => onDrillThrough(topGroup.column, topGroup.group) : undefined}
        />

        <KpiCard
          label="Group Needing Attention"
          value={bottomGroup ? bottomGroup.group : '—'}
          statusText={bottomGroup ? formatNum(bottomGroup.avgGrade, 2) : undefined}
          sublabel={
            bottomGroup
              ? `${bottomGroup.column} · n=${bottomGroup.count.toLocaleString()}`
              : 'Requires categorical group (n≥3)'
          }
          tone="danger"
          onClick={
            bottomGroup ? () => onDrillThrough(bottomGroup.column, bottomGroup.group) : undefined
          }
        />

        <KpiCard
          label="Strongest Numeric Association"
          value={strongestAssociation ? strongestAssociation.colX : 'N/A'}
          statusText={
            strongestAssociation?.r !== null && strongestAssociation
              ? `r = ${strongestAssociation.r.toFixed(2)}`
              : undefined
          }
          sublabel={
            strongestAssociation
              ? `${describeCorrelationStrength(strongestAssociation.r)} · n=${strongestAssociation.n}`
              : 'Requires ≥2 numeric columns'
          }
          tone="blue"
        />
      </div>

      {/* Row 2: Performance Tier Monitoring + Support Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-[#142B4A]">
            Performance Category Standing
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5 mb-4">
            {metrics.tiersEnabled
              ? dataset.tierRuleDescription
              : 'Performance tiers are disabled in Dataset Preparation.'}
          </p>

          {metrics.tiersEnabled ? (
            <div className="space-y-4">
              {[
                {
                  label: 'High Performance',
                  count: metrics.highCount,
                  pct: metrics.highPct,
                  color: '#0F766E',
                  rule: `≥ ${config.highThreshold}`,
                },
                {
                  label: 'Moderate Performance',
                  count: metrics.modCount,
                  pct: metrics.modPct,
                  color: '#2563EB',
                  rule: `${config.lowThreshold} – ${config.highThreshold}`,
                },
                {
                  label: 'Low Performance (Support Criteria)',
                  count: metrics.lowCount,
                  pct: metrics.lowPct,
                  color: '#DC2626',
                  rule: `< ${config.lowThreshold}`,
                },
              ].map((tier) => (
                <div key={tier.label}>
                  <div className="flex items-baseline justify-between text-xs mb-1">
                    <span className="font-medium text-[#1F2937]">
                      {tier.label}{' '}
                      <span className="text-[#64748B] font-normal">({tier.rule})</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#142B4A] font-semibold">
                      {tier.count.toLocaleString()}{' '}
                      <span className="text-[#64748B] font-normal">({formatPct(tier.pct, 1)})</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{ width: `${Math.min(100, tier.pct)}%`, backgroundColor: tier.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-[#64748B]">
              Enable scale or quartile cutoffs to track academic support counts.
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Cohort Performance Watchlist (Lowest Mean {gradeCol})
              </h2>
              <p className="text-xs text-[#64748B]">
                Groups with at least 3 filtered records ranked by academic support priority
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-medium">
                  <th className="py-2.5 px-4">Dimension</th>
                  <th className="py-2.5 px-4">Group</th>
                  <th className="py-2.5 px-4 text-right">Records</th>
                  <th className="py-2.5 px-4 text-right">Mean {gradeCol}</th>
                  {metrics.tiersEnabled && <th className="py-2.5 px-4 text-right">Low Tier %</th>}
                  <th className="py-2.5 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...allGroupBenchmarks]
                  .reverse()
                  .slice(0, 6)
                  .map((c) => (
                    <tr
                      key={`${c.column}__${c.group}`}
                      className="hover:bg-[#F5F7FB]/80 transition-colors"
                    >
                      <td className="py-2.5 px-4 text-[#64748B]">{c.column}</td>
                      <td className="py-2.5 px-4 font-medium text-[#142B4A]">{c.group}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1F2937]">
                        {c.count.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#DC2626]">
                        {formatNum(c.avgGrade, 2)}
                      </td>
                      {metrics.tiersEnabled && (
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#DC2626]">
                          {formatPct(c.lowPct, 1)}
                        </td>
                      )}
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDrillThrough(c.column, c.group)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#142B4A] cursor-pointer whitespace-nowrap"
                        >
                          Drill
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                {allGroupBenchmarks.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#64748B]">
                      No multi-record categorical cohorts available under current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 3: Interactive What-If Grading Threshold Simulator */}
      {gradeCol && metrics.validGradeCount > 0 && gradeMax > gradeMin && (
        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
              <div>
                <h2 className="text-sm font-semibold text-[#142B4A]">
                  What-If Threshold Simulator ({gradeCol})
                </h2>
                <p className="text-xs text-[#64748B]">
                  Adjust policy cutoffs to model real-time shifts in honor-roll and academic support
                  cohorts
                </p>
              </div>
            </div>

            {simChanged && onApplyThresholds && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSimHigh(config.highThreshold);
                    setSimLow(config.lowThreshold);
                  }}
                  className="h-8 px-3 rounded border border-slate-200 text-xs font-medium text-[#64748B] hover:text-[#142B4A] cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => onApplyThresholds(simHigh, simLow)}
                  className="h-8 px-3.5 rounded bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
                >
                  Apply Cutoffs to Dashboard
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-6 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[#0F766E]">High Performance Cutoff (≥)</span>
                  <span className="font-mono tabular-nums font-semibold text-[#142B4A]">
                    {formatNum(simHigh, sliderStep < 1 ? 1 : 0)}
                  </span>
                </div>
                <input
                  type="range"
                  min={gradeMin}
                  max={gradeMax}
                  step={sliderStep}
                  value={simHigh}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setSimHigh(Math.max(next, simLow));
                  }}
                  className="w-full accent-[#0F766E] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[#DC2626]">
                    Academic Support Threshold (&lt;)
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-[#142B4A]">
                    {formatNum(simLow, sliderStep < 1 ? 1 : 0)}
                  </span>
                </div>
                <input
                  type="range"
                  min={gradeMin}
                  max={gradeMax}
                  step={sliderStep}
                  value={simLow}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setSimLow(Math.min(next, simHigh));
                  }}
                  className="w-full accent-[#DC2626] cursor-pointer"
                />
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-md border border-slate-200/80 bg-[#F8FAFC]">
                <div className="text-[11px] text-[#64748B]">Simulated High</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#0F766E]">
                  {simulatedMetrics.highCount.toLocaleString()}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#64748B]">
                  {formatPct(simulatedMetrics.highPct, 1)}
                  {metrics.tiersEnabled && (
                    <span className="ml-1">
                      ({simulatedMetrics.highCount - metrics.highCount >= 0 ? '+' : ''}
                      {simulatedMetrics.highCount - metrics.highCount})
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-md border border-slate-200/80 bg-[#F8FAFC]">
                <div className="text-[11px] text-[#64748B]">Simulated Moderate</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#2563EB]">
                  {simulatedMetrics.modCount.toLocaleString()}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#64748B]">
                  {formatPct(simulatedMetrics.modPct, 1)}
                </div>
              </div>

              <div className="p-3.5 rounded-md border border-slate-200/80 bg-[#F8FAFC]">
                <div className="text-[11px] text-[#64748B]">Simulated Support</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#DC2626]">
                  {simulatedMetrics.lowCount.toLocaleString()}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#64748B]">
                  {formatPct(simulatedMetrics.lowPct, 1)}
                  {metrics.tiersEnabled && (
                    <span className="ml-1">
                      ({simulatedMetrics.lowCount - metrics.lowCount >= 0 ? '+' : ''}
                      {simulatedMetrics.lowCount - metrics.lowCount})
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Row 4: Concise Data-Supported Institutional Actions */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-[#142B4A]">
            Data-Supported Institutional Actions
          </h2>
          <p className="text-xs text-[#64748B]">
            Short, operational recommendations derived strictly from the active filtered measures
          </p>
        </div>

        {dataActions.length === 0 ? (
          <div className="text-xs text-[#64748B]">
            Upload a dataset with performance grades and grouping variables to generate
            data-supported actions.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dataActions.map((act, idx) => (
              <div
                key={act.title}
                className="p-4 rounded-md border border-slate-200/80 bg-[#F8FAFC]/70"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-xs font-semibold text-[#142B4A]">
                    0{idx + 1}. {act.title}
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums font-medium text-[#2563EB] whitespace-nowrap shrink-0">
                    {act.metric}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">{act.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
