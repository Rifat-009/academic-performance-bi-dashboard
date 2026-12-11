import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Scale } from 'lucide-react';
import type { CleanRow, DatasetState, FilterState } from '../types/analytics';
import { computeWelchTTest } from '../utils/advancedStats';
import {
  formatNum,
  formatPct,
  getCategorizableColumns,
  getDynamicTitle,
} from '../utils/stats';
import { KpiCard } from './KpiCard';
import { ReportPageTooltip } from './CustomTooltip';

interface PageAbTesterProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  filters: FilterState;
}

export const PageAbTester: React.FC<PageAbTesterProps> = ({
  dataset,
  filteredRows,
  filters,
}) => {
  const { config, profiles, hasDerivedAgeGroup } = dataset;
  const gradeCol = config.primaryGradeColumn;

  const dimensions = useMemo(
    () => getCategorizableColumns(profiles, hasDerivedAgeGroup),
    [profiles, hasDerivedAgeGroup]
  );

  const [selectedDim, setSelectedDim] = useState<string>('');
  const activeDim =
    selectedDim && dimensions.includes(selectedDim) ? selectedDim : dimensions[0] ?? '';

  // Compute available groups within active dimension with >= 2 valid grade rows
  const groupBuckets = useMemo(() => {
    const map = new Map<string, number[]>();
    if (!activeDim || !gradeCol) return map;
    for (const r of filteredRows) {
      const g = r[gradeCol];
      if (typeof g !== 'number' || !Number.isFinite(g)) continue;
      const rawCat = r[activeDim];
      const key =
        rawCat === null || rawCat === undefined || String(rawCat).trim() === ''
          ? '(Blank)'
          : String(rawCat);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(g);
    }
    return map;
  }, [filteredRows, activeDim, gradeCol]);

  const eligibleGroups = useMemo(
    () =>
      Array.from(groupBuckets.entries())
        .filter(([, vals]) => vals.length >= 2)
        .sort((a, b) => b[1].length - a[1].length)
        .map(([k]) => k),
    [groupBuckets]
  );

  const [groupA, setGroupA] = useState<string>('');
  const [groupB, setGroupB] = useState<string>('');

  useEffect(() => {
    if (eligibleGroups.length >= 2) {
      setGroupA((prev) => (eligibleGroups.includes(prev) ? prev : eligibleGroups[0]));
      setGroupB((prev) =>
        eligibleGroups.includes(prev) && prev !== eligibleGroups[0] ? prev : eligibleGroups[1]
      );
    } else {
      setGroupA('');
      setGroupB('');
    }
  }, [eligibleGroups]);

  const effectiveA = eligibleGroups.includes(groupA) ? groupA : eligibleGroups[0] ?? '';
  const effectiveB =
    eligibleGroups.includes(groupB) && groupB !== effectiveA
      ? groupB
      : eligibleGroups.find((g) => g !== effectiveA) ?? '';

  const testResult = useMemo(() => {
    if (!effectiveA || !effectiveB) return null;
    const valsA = groupBuckets.get(effectiveA) ?? [];
    const valsB = groupBuckets.get(effectiveB) ?? [];
    return computeWelchTTest(valsA, valsB, effectiveA, effectiveB);
  }, [groupBuckets, effectiveA, effectiveB]);

  // Overlaid normalized distribution histogram (percentage share per bin so unequal n compares fairly!)
  const overlayHistogram = useMemo(() => {
    if (!effectiveA || !effectiveB) return [];
    const valsA = groupBuckets.get(effectiveA) ?? [];
    const valsB = groupBuckets.get(effectiveB) ?? [];
    const all = [...valsA, ...valsB];
    if (all.length < 4) return [];

    const min = Math.min(...all);
    const max = Math.max(...all);
    if (min === max) return [];

    const bins = 8;
    const step = (max - min) / bins;
    const result = Array.from({ length: bins }, (_, i) => {
      const lo = min + i * step;
      const hi = min + (i + 1) * step;
      return {
        label: `${lo.toFixed(1)}–${hi.toFixed(1)}`,
        lo,
        hi,
        countA: 0,
        countB: 0,
        pctA: 0,
        pctB: 0,
      };
    });

    for (const v of valsA) {
      const idx = Math.min(bins - 1, Math.max(0, Math.floor((v - min) / step)));
      result[idx].countA++;
    }
    for (const v of valsB) {
      const idx = Math.min(bins - 1, Math.max(0, Math.floor((v - min) / step)));
      result[idx].countB++;
    }
    for (const b of result) {
      b.pctA = valsA.length > 0 ? Number(((b.countA / valsA.length) * 100).toFixed(1)) : 0;
      b.pctB = valsB.length > 0 ? Number(((b.countB / valsB.length) * 100).toFixed(1)) : 0;
    }
    return result;
  }, [groupBuckets, effectiveA, effectiveB]);

  const formatP = (p: number) => (p < 0.0001 ? '< 0.0001' : p.toFixed(4));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
          STATISTICAL HYPOTHESIS TESTER (A/B COHORT COMPARISON)
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          {getDynamicTitle(
            `Welch’s Two-Sample t-Test, 95% Confidence Interval & Cohen’s d Effect Size (${gradeCol})`,
            filters
          )}
        </p>
      </div>

      {/* Cohort Selection Bar */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="ab-dim" className="block text-[11px] font-medium text-[#64748B] mb-1">
            Grouping Dimension
          </label>
          <select
            id="ab-dim"
            value={activeDim}
            onChange={(e) => setSelectedDim(e.target.value)}
            className="h-9 px-3 rounded-md border border-slate-200 bg-white text-xs text-[#142B4A] font-medium min-w-[160px]"
          >
            {dimensions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ab-group-a" className="block text-[11px] font-medium text-[#2563EB] mb-1">
            Cohort A
          </label>
          <select
            id="ab-group-a"
            value={effectiveA}
            onChange={(e) => {
              const nextA = e.target.value;
              if (nextA === effectiveB) {
                setGroupB(effectiveA);
              }
              setGroupA(nextA);
            }}
            className="h-9 px-3 rounded-md border border-[#2563EB] bg-[#EFF6FF] text-xs text-[#142B4A] font-medium min-w-[160px]"
          >
            {eligibleGroups.map((g) => (
              <option key={g} value={g}>
                {g} (n={groupBuckets.get(g)?.length ?? 0})
              </option>
            ))}
          </select>
        </div>

        <span className="pb-2 text-xs font-semibold text-[#64748B]">vs.</span>

        <div>
          <label htmlFor="ab-group-b" className="block text-[11px] font-medium text-[#0F766E] mb-1">
            Cohort B
          </label>
          <select
            id="ab-group-b"
            value={effectiveB}
            onChange={(e) => setGroupB(e.target.value)}
            className="h-9 px-3 rounded-md border border-[#0F766E] bg-[#F0FDFA] text-xs text-[#142B4A] font-medium min-w-[160px]"
          >
            {eligibleGroups
              .filter((g) => g !== effectiveA)
              .map((g) => (
                <option key={g} value={g}>
                  {g} (n={groupBuckets.get(g)?.length ?? 0})
                </option>
              ))}
          </select>
        </div>
      </div>

      {!testResult ? (
        <div className="bg-white border border-slate-200/90 rounded-lg p-8 text-center text-xs text-[#64748B]">
          Select a categorical column containing at least two cohorts with 2+ valid {gradeCol}{' '}
          records each to run Welch’s t-test.
        </div>
      ) : (
        <>
          {/* Significance Summary Banner */}
          <div className="bg-white border border-slate-200/90 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Scale
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  testResult.significant05 ? 'text-[#0F766E]' : 'text-[#64748B]'
                }`}
              />
              <div className="text-xs text-[#1F2937] leading-relaxed">
                <strong className="text-[#142B4A]">
                  {testResult.significant05
                    ? `Statistically significant difference detected (p = ${formatP(testResult.pValue)} < 0.05).`
                    : `No statistically significant difference at α = 0.05 (p = ${formatP(testResult.pValue)}).`}
                </strong>{' '}
                Cohort <strong>{testResult.groupA}</strong> averages{' '}
                <span className="font-mono tabular-nums font-semibold">
                  {testResult.meanDiff >= 0 ? '+' : ''}
                  {formatNum(testResult.meanDiff, 2)}
                </span>{' '}
                points relative to <strong>{testResult.groupB}</strong> (95% CI:{' '}
                <span className="font-mono tabular-nums">
                  [{formatNum(testResult.ciLow, 2)}, {formatNum(testResult.ciHigh, 2)}]
                </span>
                ), representing a <strong>{testResult.effectLabel.toLowerCase()}</strong> practical
                effect size (Cohen’s d = {formatNum(testResult.cohensD, 2)}).
              </div>
            </div>
          </div>

          {/* 5 Statistical KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <KpiCard
              label="Mean Difference (A − B)"
              value={`${testResult.meanDiff >= 0 ? '+' : ''}${formatNum(testResult.meanDiff, 2)}`}
              sublabel={`SE = ${formatNum(testResult.seDiff, 3)}`}
              tone={testResult.meanDiff >= 0 ? 'blue' : 'warning'}
            />
            <KpiCard
              label="Two-Tailed p-Value"
              value={formatP(testResult.pValue)}
              statusText={testResult.significant05 ? 'Significant' : 'Not Significant'}
              sublabel={testResult.significant01 ? 'α = 0.01 threshold met' : 'Tested at α = 0.05'}
              tone={testResult.significant05 ? 'teal' : 'neutral'}
            />
            <KpiCard
              label="Welch t-Statistic"
              value={formatNum(testResult.tStat, 3)}
              sublabel={`df = ${formatNum(testResult.df, 1)}`}
              tone="navy"
            />
            <KpiCard
              label="95% Confidence Interval"
              value={`${formatNum(testResult.ciLow, 2)} to ${formatNum(testResult.ciHigh, 2)}`}
              sublabel="Expected mean gap range"
              tone="navy"
            />
            <KpiCard
              label="Cohen’s d Effect Size"
              value={formatNum(testResult.cohensD, 2)}
              statusText={testResult.effectLabel}
              sublabel="Practical magnitude"
              tone={
                testResult.effectLabel === 'Large' || testResult.effectLabel === 'Medium'
                  ? 'blue'
                  : 'neutral'
              }
            />
          </div>

          {/* Overlaid Distribution + Cohort Stats Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Normalized Grade Distribution Overlay (% within Each Cohort)
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                Normalized percentages enable fair visual comparison even when cohort sizes differ
              </p>

              <div className="h-[260px] w-full">
                {overlayHistogram.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
                    All selected records share the exact same {gradeCol} value; distribution spread is zero.
                  </div>
                ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={overlayHistogram}
                    margin={{ top: 8, right: 16, left: -12, bottom: 22 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: '#64748B' }}
                      angle={-20}
                      textAnchor="end"
                      height={44}
                    />
                    <YAxis
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const b = payload[0].payload;
                        return (
                          <ReportPageTooltip
                            title={`Grade Interval: ${b.label}`}
                            rows={[
                              {
                                label: `${testResult.groupA}`,
                                value: `${formatPct(b.pctA, 1)} (n=${b.countA})`,
                                emphasis: 'navy',
                              },
                              {
                                label: `${testResult.groupB}`,
                                value: `${formatPct(b.pctB, 1)} (n=${b.countB})`,
                                emphasis: 'teal',
                              },
                            ]}
                          />
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="pctA"
                      name={testResult.groupA}
                      fill="#2563EB"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                    <Bar
                      dataKey="pctB"
                      name={testResult.groupB}
                      fill="#0F766E"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100">
                <h2 className="text-sm font-semibold text-[#142B4A]">
                  Side-by-Side Cohort Metrics
                </h2>
                <p className="text-xs text-[#64748B]">
                  Unequal-variance Welch formulation requires no equal-variance assumption
                </p>
              </div>

              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-medium">
                    <th className="py-2.5 px-4">Statistic</th>
                    <th className="py-2.5 px-4 text-right text-[#2563EB]">{testResult.groupA}</th>
                    <th className="py-2.5 px-4 text-right text-[#0F766E]">{testResult.groupB}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr>
                    <td className="py-2.5 px-4 font-sans text-[#64748B]">Sample Size (n)</td>
                    <td className="py-2.5 px-4 text-right text-[#142B4A]">
                      {testResult.nA.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#142B4A]">
                      {testResult.nB.toLocaleString()}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans text-[#64748B]">Mean {gradeCol}</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-[#142B4A]">
                      {formatNum(testResult.meanA, 2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold text-[#142B4A]">
                      {formatNum(testResult.meanB, 2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans text-[#64748B]">Median {gradeCol}</td>
                    <td className="py-2.5 px-4 text-right text-[#1F2937]">
                      {formatNum(testResult.medianA, 2)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#1F2937]">
                      {formatNum(testResult.medianB, 2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans text-[#64748B]">Std Deviation (SD)</td>
                    <td className="py-2.5 px-4 text-right text-[#64748B]">
                      {formatNum(testResult.sdA, 2)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#64748B]">
                      {formatNum(testResult.sdB, 2)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
