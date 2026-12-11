import React, { useEffect, useMemo, useState } from 'react';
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
import { Brain, Check, RotateCcw } from 'lucide-react';
import type { CleanRow, DatasetState, FilterState } from '../types/analytics';
import { classifyPerformance } from '../utils/datasetEngine';
import {
  forecastStudentGrade,
  trainGradePredictionModel,
} from '../utils/advancedStats';
import { formatNum, formatPct, getDynamicTitle } from '../utils/stats';
import { KpiCard } from './KpiCard';
import { ReportPageTooltip } from './CustomTooltip';

interface PageMlSimulatorProps {
  dataset: DatasetState;
  filteredRows: CleanRow[];
  filters: FilterState;
}

export const PageMlSimulator: React.FC<PageMlSimulatorProps> = ({
  dataset,
  filteredRows,
  filters,
}) => {
  const { config, profiles } = dataset;
  const targetCol = config.primaryGradeColumn;

  // All eligible real predictor columns (numeric or low-cardinality categorical, never PII/ID/target)
  const candidateFeatures = useMemo(() => {
    return profiles.filter(
      (p) =>
        p.included &&
        p.name !== targetCol &&
        p.semanticRole !== 'pii' &&
        p.semanticRole !== 'student_id' &&
        (p.kind === 'numeric' ||
          (p.kind === 'categorical' && p.uniqueCount >= 2 && p.uniqueCount <= 12))
    );
  }, [profiles, targetCol]);

  // Detect key requested roles: Study Hours/Time, Absences/Attendance, Parental Education
  const detectedPriorityRoles = useMemo(() => {
    const studyCol =
      candidateFeatures.find((p) => p.semanticRole === 'study_time')?.name ?? null;
    const absenceCol =
      candidateFeatures.find((p) => p.semanticRole === 'attendance')?.name ?? null;
    const parentCol =
      candidateFeatures.find((p) => p.semanticRole === 'parent_edu')?.name ?? null;
    return { studyCol, absenceCol, parentCol };
  }, [candidateFeatures]);

  // Default selected features prioritize study_time, attendance/absences, parent_edu, then top numeric predictors
  const defaultSelected = useMemo(() => {
    const picked: string[] = [];
    const { studyCol, absenceCol, parentCol } = detectedPriorityRoles;
    if (studyCol) picked.push(studyCol);
    if (absenceCol) picked.push(absenceCol);
    if (parentCol) picked.push(parentCol);

    // If fewer than 3 priority columns exist in this dataset, supplement with other real numeric predictors (e.g. previous grades)
    if (picked.length < 3) {
      for (const p of candidateFeatures) {
        if (picked.length >= 5) break;
        if (!picked.includes(p.name) && p.kind === 'numeric') {
          picked.push(p.name);
        }
      }
    }
    if (picked.length < 2) {
      for (const p of candidateFeatures) {
        if (picked.length >= 4) break;
        if (!picked.includes(p.name)) {
          picked.push(p.name);
        }
      }
    }
    return picked;
  }, [candidateFeatures, detectedPriorityRoles]);

  const [selectedFeatures, setSelectedFeatures] = useState<string[]>(defaultSelected);
  const [simInputs, setSimInputs] = useState<Record<string, number | string>>({});

  // Sync defaults when dataset or primary grade changes
  useEffect(() => {
    setSelectedFeatures(defaultSelected);
  }, [defaultSelected]);

  const toggleFeature = (col: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(col)
        ? prev.length > 1
          ? prev.filter((c) => c !== col)
          : prev
        : [...prev, col]
    );
  };

  // Train client-side Ridge OLS Regression live on filtered dataset
  const model = useMemo(
    () => trainGradePredictionModel(filteredRows, targetCol, selectedFeatures, profiles),
    [filteredRows, targetCol, selectedFeatures, profiles]
  );

  // Initialize simulator inputs to average / modal student whenever model features change
  const resetInputsToAverage = () => {
    if (!model) return;
    const defaults: Record<string, number | string> = {};
    for (const f of model.features) {
      if (f.kind === 'numeric') {
        defaults[f.column] = Number(f.mean.toFixed(f.step < 1 ? 1 : 0));
      } else {
        defaults[f.column] = f.baselineCategory;
      }
    }
    setSimInputs(defaults);
  };

  useEffect(() => {
    if (!model) return;
    setSimInputs((prev) => {
      const next: Record<string, number | string> = {};
      for (const f of model.features) {
        const existing = prev[f.column];
        if (f.kind === 'numeric') {
          if (typeof existing === 'number' && Number.isFinite(existing)) {
            next[f.column] = Math.min(f.max, Math.max(f.min, existing));
          } else {
            next[f.column] = Number(f.mean.toFixed(f.step < 1 ? 1 : 0));
          }
        } else {
          if (typeof existing === 'string' && f.categories.includes(existing)) {
            next[f.column] = existing;
          } else {
            next[f.column] = f.baselineCategory;
          }
        }
      }
      return next;
    });
  }, [model]);

  const forecast = useMemo(() => {
    if (!model) return null;
    return forecastStudentGrade(model, simInputs);
  }, [model, simInputs]);

  const predictedTier = useMemo(() => {
    if (!forecast) return null;
    return classifyPerformance(forecast.clampedGrade, config);
  }, [forecast, config]);

  const idealLine = useMemo(() => {
    if (!model) return [];
    return [
      { actual: model.targetMin, ideal: model.targetMin },
      { actual: model.targetMax, ideal: model.targetMax },
    ];
  }, [model]);

  const diagScatterData = useMemo(() => {
    if (!model) return [];
    return [
      ...model.actualVsPredicted.map((p) => ({
        actual: p.actual,
        predicted: p.predicted,
        residual: p.residual,
      })),
      ...idealLine.map((l) => ({ actual: l.actual, ideal: l.ideal })),
    ];
  }, [model, idealLine]);

  const missingRequestedLabels = useMemo(() => {
    const missing: string[] = [];
    if (!detectedPriorityRoles.studyCol) missing.push('Study Hours / Time');
    if (!detectedPriorityRoles.absenceCol) missing.push('Absences / Attendance');
    if (!detectedPriorityRoles.parentCol) missing.push('Parental Education');
    return missing;
  }, [detectedPriorityRoles]);

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
            MACHINE LEARNING GRADE PREDICTION SIMULATOR
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {getDynamicTitle(
              `Client-Side Ridge Linear Regression Forecasting ${targetCol} (80/20 Holdout Validation)`,
              filters
            )}
          </p>
        </div>

        {model && (
          <span className="text-xs font-mono tabular-nums text-[#64748B]">
            Train n={model.trainN.toLocaleString()} · Test n={model.testN.toLocaleString()}
          </span>
        )}
      </div>

      {/* Predictor Selection Strip */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-[#2563EB]" />
            <span className="text-xs font-semibold text-[#142B4A]">
              Model Predictor Features ({selectedFeatures.length} active)
            </span>
          </div>
          {missingRequestedLabels.length > 0 && (
            <span className="text-[11px] text-[#64748B]">
              Not present in dataset (excluded cleanly): {missingRequestedLabels.join(', ')}
            </span>
          )}
        </div>

        {candidateFeatures.length === 0 ? (
          <div className="text-xs text-[#64748B]">
            No eligible predictor columns found alongside {targetCol}.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {candidateFeatures.map((feat) => {
              const active = selectedFeatures.includes(feat.name);
              return (
                <button
                  key={feat.name}
                  type="button"
                  onClick={() => toggleFeature(feat.name)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#142B4A]'
                      : 'border-slate-200 bg-white text-[#64748B] hover:text-[#142B4A]'
                  }`}
                >
                  {active && <Check className="w-3 h-3 text-[#2563EB]" />}
                  <span>{feat.name}</span>
                  <span className="text-[10px] text-[#94A3B8]">
                    {feat.kind === 'numeric' ? '#' : 'Cat'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!model || !forecast ? (
        <div className="bg-white border border-slate-200/90 rounded-lg p-8 text-center text-xs text-[#64748B]">
          At least 10 valid filtered records and 1 active predictor are required to train the
          regression model. Try broadening your slicers or selecting additional predictors.
        </div>
      ) : (
        <>
          {/* Model Evaluation KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label={model.testN >= 3 ? 'Holdout Test R²' : 'In-Sample R²'}
              value={formatPct(Math.max(0, model.testR2) * 100, 1)}
              sublabel={
                model.testN >= 3
                  ? 'Variance explained on unseen 20%'
                  : 'Evaluated on training set (n < 15)'
              }
              tone={model.testR2 >= 0.5 ? 'teal' : model.testR2 >= 0.2 ? 'blue' : 'warning'}
            />
            <KpiCard
              label="Training R²"
              value={formatPct(Math.max(0, model.trainR2) * 100, 1)}
              sublabel={`Fitted on ${model.trainN.toLocaleString()} records`}
              tone="navy"
            />
            <KpiCard
              label="Root Mean Squared Error (RMSE)"
              value={formatNum(model.rmse, 2)}
              sublabel={`±${formatNum(1.96 * model.rmse, 2)} (95% interval)`}
              tone="blue"
            />
            <KpiCard
              label="Mean Absolute Error (MAE)"
              value={formatNum(model.mae, 2)}
              sublabel={`Average error in ${targetCol} units`}
              tone="neutral"
            />
          </div>

          {/* Interactive Forecast Simulator (Left Controls 7 cols + Right Live Forecast 5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-lg p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#142B4A]">
                    Interactive Student Profile Controls
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Adjust numeric sliders and student attributes to forecast final {targetCol}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetInputsToAverage}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-slate-200 text-xs font-medium text-[#1F2937] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#64748B]" />
                  Reset to Mean
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {model.features.map((feat) => {
                  if (feat.kind === 'numeric') {
                    const curVal =
                      typeof simInputs[feat.column] === 'number'
                        ? (simInputs[feat.column] as number)
                        : feat.mean;
                    return (
                      <div
                        key={feat.column}
                        className="p-3.5 rounded-md border border-slate-200/80 bg-[#F8FAFC]"
                      >
                        <div className="flex items-baseline justify-between gap-2 mb-1.5">
                          <label
                            htmlFor={`ml-input-${feat.column}`}
                            className="text-xs font-medium text-[#142B4A] truncate"
                          >
                            {feat.column}
                          </label>
                          <span className="text-xs font-mono tabular-nums font-semibold text-[#2563EB]">
                            {formatNum(curVal, feat.step < 1 ? 1 : 0)}
                          </span>
                        </div>
                        <input
                          id={`ml-input-${feat.column}`}
                          type="range"
                          min={feat.min}
                          max={feat.max}
                          step={feat.step}
                          value={curVal}
                          onChange={(e) =>
                            setSimInputs((prev) => ({
                              ...prev,
                              [feat.column]: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#2563EB] cursor-pointer"
                        />
                        <div className="mt-1 flex justify-between text-[10px] font-mono tabular-nums text-[#64748B]">
                          <span>Min {formatNum(feat.min, 1)}</span>
                          <span>Avg {formatNum(feat.mean, 1)}</span>
                          <span>Max {formatNum(feat.max, 1)}</span>
                        </div>
                      </div>
                    );
                  }

                  const curCat = String(simInputs[feat.column] ?? feat.baselineCategory);
                  return (
                    <div
                      key={feat.column}
                      className="p-3.5 rounded-md border border-slate-200/80 bg-[#F8FAFC]"
                    >
                      <label
                        htmlFor={`ml-select-${feat.column}`}
                        className="block text-xs font-medium text-[#142B4A] mb-2 truncate"
                      >
                        {feat.column}
                      </label>
                      <select
                        id={`ml-select-${feat.column}`}
                        value={curCat}
                        onChange={(e) =>
                          setSimInputs((prev) => ({
                            ...prev,
                            [feat.column]: e.target.value,
                          }))
                        }
                        className="w-full h-8 px-2.5 rounded border border-slate-200 bg-white text-xs text-[#1F2937] outline-none focus:border-[#2563EB]"
                      >
                        {feat.categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <div className="mt-1.5 text-[10px] text-[#64748B]">
                        Baseline category: {feat.baselineCategory}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Forecast Result Card + Feature Contribution Breakdown */}
            <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-lg p-5 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-[#64748B]">
                  Forecasted Final {targetCol}
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-3">
                  <span className="text-4xl font-bold font-mono tabular-nums text-[#142B4A]">
                    {formatNum(forecast.clampedGrade, 2)}
                  </span>
                  {predictedTier && (
                    <span
                      className={`text-xs font-semibold ${
                        predictedTier === 'High Performance'
                          ? 'text-[#0F766E]'
                          : predictedTier === 'Low Performance'
                          ? 'text-[#DC2626]'
                          : 'text-[#2563EB]'
                      }`}
                    >
                      {predictedTier}
                    </span>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B] font-mono tabular-nums">
                  <span>
                    95% Interval: {formatNum(forecast.ciLow, 1)} – {formatNum(forecast.ciHigh, 1)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      forecast.deltaVsMean >= 0 ? 'text-[#0F766E] font-medium' : 'text-[#DC2626] font-medium'
                    }
                  >
                    {forecast.deltaVsMean >= 0 ? '+' : ''}
                    {formatNum(forecast.deltaVsMean, 2)} vs mean
                  </span>
                </div>

                {/* Factor Contribution Breakdown */}
                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="text-xs font-semibold text-[#142B4A] mb-3">
                    Input Contribution Breakdown (vs Model Intercept {formatNum(model.intercept, 2)})
                  </div>
                  <div className="space-y-2.5">
                    {forecast.contributions.map((c) => {
                      const pos = c.effect >= 0;
                      const barPct = Math.min(
                        100,
                        (Math.abs(c.effect) / Math.max(model.rmse * 1.5, 1)) * 100
                      );
                      return (
                        <div key={c.feature} className="text-xs">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[#1F2937] truncate">
                              {c.feature}{' '}
                              <span className="text-[#64748B]">({c.inputDisplay})</span>
                            </span>
                            <span
                              className={`font-mono tabular-nums font-medium shrink-0 ${
                                pos ? 'text-[#0F766E]' : 'text-[#DC2626]'
                              }`}
                            >
                              {pos ? '+' : ''}
                              {formatNum(c.effect, 2)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${barPct}%`,
                                backgroundColor: pos ? '#0F766E' : '#DC2626',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <p className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-[#64748B] leading-relaxed">
                Statistical modeling note: predictions reflect linear patterns learned from your
                filtered records and should support—not replace—academic advising.
              </p>
            </div>
          </div>

          {/* Model Diagnostics Row: Standardized Feature Importance + Actual vs Predicted */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Relative Feature Influence (%)
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                Standardized regression weight magnitude across selected predictors
              </p>

              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={model.featureImportance}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis
                      type="number"
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="feature"
                      width={115}
                      tick={{ fontSize: 11, fill: '#1F2937' }}
                      tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload[0].payload;
                        return (
                          <ReportPageTooltip
                            title={item.feature}
                            subtitle={`Direction: ${item.direction}`}
                            rows={[
                              {
                                label: 'Relative Share',
                                value: formatPct(item.importance, 1),
                                emphasis: 'navy',
                              },
                            ]}
                          />
                        );
                      }}
                    />
                    <Bar dataKey="importance" radius={[0, 4, 4, 0]} maxBarSize={24}>
                      {model.featureImportance.map((f) => (
                        <Cell
                          key={f.feature}
                          fill={
                            f.direction === 'positive'
                              ? '#0F766E'
                              : f.direction === 'negative'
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

            <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-lg p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#142B4A]">
                    Holdout Validation: Actual vs. Predicted {targetCol}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Points closer to the dashed diagonal represent more accurate model predictions
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#64748B]">
                  Test R² = {model.testR2.toFixed(3)}
                </span>
              </div>

              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={diagScatterData}
                    margin={{ top: 8, right: 16, left: -8, bottom: 18 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      type="number"
                      dataKey="actual"
                      domain={[model.targetMin, model.targetMax]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      label={{
                        value: `Actual ${targetCol}`,
                        position: 'insideBottom',
                        offset: -10,
                        fontSize: 11,
                        fill: '#64748B',
                      }}
                    />
                    <YAxis
                      type="number"
                      domain={[model.targetMin, model.targetMax]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0].payload;
                        if (pt.predicted === undefined) return null;
                        return (
                          <ReportPageTooltip
                            title="Holdout Test Record"
                            rows={[
                              { label: 'Actual', value: formatNum(pt.actual, 2), emphasis: 'navy' },
                              { label: 'Predicted', value: formatNum(pt.predicted, 2) },
                              {
                                label: 'Residual (Error)',
                                value: `${pt.residual >= 0 ? '+' : ''}${formatNum(pt.residual, 2)}`,
                                emphasis: Math.abs(pt.residual) > model.rmse ? 'danger' : 'teal',
                              },
                            ]}
                          />
                        );
                      }}
                    />
                    <ReferenceLine y={model.targetMean} stroke="#CBD5E1" strokeDasharray="3 3" />
                    <Scatter
                      dataKey="predicted"
                      fill="#2563EB"
                      fillOpacity={0.6}
                      isAnimationActive={false}
                    />
                    <Line
                      dataKey="ideal"
                      stroke="#142B4A"
                      strokeWidth={1.75}
                      strokeDasharray="5 4"
                      dot={false}
                      activeDot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
