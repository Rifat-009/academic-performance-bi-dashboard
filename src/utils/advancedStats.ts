import type { CleanRow, CleaningConfig, ColumnProfile } from '../types/analytics';
import { quantile } from './datasetEngine';

/* ============================================================================
 * 1. EXACT STATISTICAL DISTRIBUTIONS & WELCH'S TWO-SAMPLE T-TEST (A/B TESTER)
 * ============================================================================ */

function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zm + i);
  }
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const maxIter = 200;
  const eps = 3e-12;
  const fpmin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpmin) d = fpmin;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function studentTTwoTailedP(tAbs: number, df: number): number {
  if (!Number.isFinite(tAbs) || !Number.isFinite(df) || df <= 0) return 1;
  if (tAbs === 0) return 1;
  const x = df / (df + tAbs * tAbs);
  return Math.max(0, Math.min(1, regularizedIncompleteBeta(df / 2, 0.5, x)));
}

function exactCriticalT95(df: number): number {
  if (!Number.isFinite(df) || df <= 0) return 1.96;
  // Bisection on exact two-tailed Student-t p-value to solve P(|T_df| >= t) = 0.05
  let lo = 1.95;
  let hi = df < 1 ? 65 : df < 2 ? 15 : 5;
  while (studentTTwoTailedP(hi, df) > 0.05 && hi < 1000) {
    hi *= 2;
  }
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (studentTTwoTailedP(mid, df) > 0.05) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

export interface WelchTestResult {
  groupA: string;
  groupB: string;
  nA: number;
  nB: number;
  meanA: number;
  meanB: number;
  medianA: number;
  medianB: number;
  sdA: number;
  sdB: number;
  meanDiff: number;
  seDiff: number;
  tStat: number;
  df: number;
  pValue: number;
  ciLow: number;
  ciHigh: number;
  cohensD: number;
  effectLabel: 'Negligible' | 'Small' | 'Medium' | 'Large';
  significant05: boolean;
  significant01: boolean;
}

export function computeWelchTTest(
  valuesA: number[],
  valuesB: number[],
  groupA: string,
  groupB: string
): WelchTestResult | null {
  const nA = valuesA.length;
  const nB = valuesB.length;
  if (nA < 2 || nB < 2) return null;

  const sortedA = [...valuesA].sort((a, b) => a - b);
  const sortedB = [...valuesB].sort((a, b) => a - b);
  const meanA = sortedA.reduce((s, v) => s + v, 0) / nA;
  const meanB = sortedB.reduce((s, v) => s + v, 0) / nB;
  const medianA = quantile(sortedA, 0.5);
  const medianB = quantile(sortedB, 0.5);

  const varA = sortedA.reduce((s, v) => s + (v - meanA) ** 2, 0) / (nA - 1);
  const varB = sortedB.reduce((s, v) => s + (v - meanB) ** 2, 0) / (nB - 1);
  const sdA = Math.sqrt(varA);
  const sdB = Math.sqrt(varB);

  const meanDiff = meanA - meanB;
  const seSq = varA / nA + varB / nB;
  const seDiff = Math.sqrt(seSq);

  const pooledSd = Math.sqrt(((nA - 1) * varA + (nB - 1) * varB) / (nA + nB - 2));
  const cohensD = pooledSd > 0 ? meanDiff / pooledSd : 0;
  const absD = Math.abs(cohensD);
  const effectLabel: WelchTestResult['effectLabel'] =
    absD >= 0.8 ? 'Large' : absD >= 0.5 ? 'Medium' : absD >= 0.2 ? 'Small' : 'Negligible';

  if (seDiff === 0) {
    return {
      groupA,
      groupB,
      nA,
      nB,
      meanA,
      meanB,
      medianA,
      medianB,
      sdA,
      sdB,
      meanDiff,
      seDiff: 0,
      tStat: 0,
      df: nA + nB - 2,
      pValue: meanDiff === 0 ? 1 : 0,
      ciLow: meanDiff,
      ciHigh: meanDiff,
      cohensD,
      effectLabel,
      significant05: meanDiff !== 0,
      significant01: meanDiff !== 0,
    };
  }

  const tStat = meanDiff / seDiff;
  const dfNum = seSq * seSq;
  const dfDen =
    (varA / nA) ** 2 / (nA - 1) + (varB / nB) ** 2 / (nB - 1);
  const df = dfDen > 0 ? dfNum / dfDen : nA + nB - 2;
  const pValue = studentTTwoTailedP(Math.abs(tStat), df);
  const tCrit = exactCriticalT95(df);

  return {
    groupA,
    groupB,
    nA,
    nB,
    meanA,
    meanB,
    medianA,
    medianB,
    sdA,
    sdB,
    meanDiff,
    seDiff,
    tStat,
    df,
    pValue,
    ciLow: meanDiff - tCrit * seDiff,
    ciHigh: meanDiff + tCrit * seDiff,
    cohensD,
    effectLabel,
    significant05: pValue < 0.05,
    significant01: pValue < 0.01,
  };
}

/* ============================================================================
 * 2. AD-HOC PIVOT TABLE ENGINE (1D & 2D CROSS-TAB)
 * ============================================================================ */

export type PivotAggregation = 'mean' | 'median' | 'count' | 'min' | 'max' | 'stdDev';

export interface PivotResult {
  rowKeys: string[];
  colKeys: string[];
  cells: Record<string, Record<string, { value: number | null; count: number }>>;
  rowTotals: Record<string, { value: number | null; count: number }>;
  colTotals: Record<string, { value: number | null; count: number }>;
  grandTotal: { value: number | null; count: number };
  minCell: number;
  maxCell: number;
}

function aggregateNumbers(nums: number[], agg: PivotAggregation): number | null {
  if (agg === 'count') return nums.length;
  if (nums.length === 0) return null;
  if (agg === 'mean') return nums.reduce((a, b) => a + b, 0) / nums.length;
  const sorted = [...nums].sort((a, b) => a - b);
  if (agg === 'median') return quantile(sorted, 0.5);
  if (agg === 'min') return sorted[0];
  if (agg === 'max') return sorted[sorted.length - 1];
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  if (nums.length < 2) return 0;
  const variance = nums.reduce((a, v) => a + (v - mean) ** 2, 0) / (nums.length - 1);
  return Math.sqrt(variance);
}

export function computePivotTable(
  rows: CleanRow[],
  rowDim: string,
  colDim: string | null,
  valueCol: string,
  agg: PivotAggregation
): PivotResult {
  const cellBuckets = new Map<string, Map<string, number[]>>();
  const rowAll = new Map<string, number[]>();
  const colAll = new Map<string, number[]>();
  const grandAll: number[] = [];

  for (const r of rows) {
    const rawR = r[rowDim];
    const rKey = rawR === null || rawR === undefined || String(rawR).trim() === '' ? '(Blank)' : String(rawR);
    const cKey = colDim
      ? (() => {
          const rawC = r[colDim];
          return rawC === null || rawC === undefined || String(rawC).trim() === ''
            ? '(Blank)'
            : String(rawC);
        })()
      : 'All';

    const val = r[valueCol];
    const numVal = typeof val === 'number' && Number.isFinite(val) ? val : null;
    if (agg !== 'count' && numVal === null) continue;
    const pushed = numVal ?? 1;

    if (!cellBuckets.has(rKey)) cellBuckets.set(rKey, new Map());
    const colMap = cellBuckets.get(rKey)!;
    if (!colMap.has(cKey)) colMap.set(cKey, []);
    colMap.get(cKey)!.push(pushed);

    if (!rowAll.has(rKey)) rowAll.set(rKey, []);
    rowAll.get(rKey)!.push(pushed);

    if (!colAll.has(cKey)) colAll.set(cKey, []);
    colAll.get(cKey)!.push(pushed);

    grandAll.push(pushed);
  }

  const rowKeys = Array.from(rowAll.keys())
    .sort((a, b) => (rowAll.get(b)?.length ?? 0) - (rowAll.get(a)?.length ?? 0))
    .slice(0, 20);
  const colKeys = Array.from(colAll.keys())
    .sort((a, b) => (colAll.get(b)?.length ?? 0) - (colAll.get(a)?.length ?? 0))
    .slice(0, 12);

  const cells: PivotResult['cells'] = {};
  const rowTotals: PivotResult['rowTotals'] = {};
  const colTotals: PivotResult['colTotals'] = {};
  let minCell = Infinity;
  let maxCell = -Infinity;

  for (const rk of rowKeys) {
    cells[rk] = {};
    for (const ck of colKeys) {
      const arr = cellBuckets.get(rk)?.get(ck) ?? [];
      const val = arr.length > 0 ? aggregateNumbers(arr, agg) : null;
      cells[rk][ck] = { value: val, count: arr.length };
      if (val !== null) {
        if (val < minCell) minCell = val;
        if (val > maxCell) maxCell = val;
      }
    }
    const rArr = rowAll.get(rk) ?? [];
    rowTotals[rk] = { value: aggregateNumbers(rArr, agg), count: rArr.length };
  }

  for (const ck of colKeys) {
    const cArr = colAll.get(ck) ?? [];
    colTotals[ck] = { value: aggregateNumbers(cArr, agg), count: cArr.length };
  }

  return {
    rowKeys,
    colKeys,
    cells,
    rowTotals,
    colTotals,
    grandTotal: { value: aggregateNumbers(grandAll, agg), count: grandAll.length },
    minCell: Number.isFinite(minCell) ? minCell : 0,
    maxCell: Number.isFinite(maxCell) ? maxCell : 1,
  };
}

/* ============================================================================
 * 3. OUTLIER & EARLY-WARNING RISK TRIAGE ENGINE
 * ============================================================================ */

export interface FlaggedRecord {
  rowIndex: number;
  row: CleanRow;
  grade: number;
  zScore: number;
  iqrFlag: 'Low Outlier' | 'High Outlier' | null;
  zFlag: boolean;
  gradeDrop: number | null;
  dropFlag: boolean;
  riskReasons: string[];
  severity: 'High Risk' | 'Watch' | 'High Outlier';
}

export interface RiskTriageSummary {
  totalEvaluated: number;
  q1: number;
  q3: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
  mean: number;
  stdDev: number;
  lowOutlierCount: number;
  highOutlierCount: number;
  zScoreAnomalyCount: number;
  steepDropCount: number;
  previousGradeCol: string | null;
  flagged: FlaggedRecord[];
}

export function computeRiskTriage(
  rows: CleanRow[],
  config: CleaningConfig,
  profiles: ColumnProfile[],
  zThreshold = 2.0,
  dropThresholdPct = 15
): RiskTriageSummary {
  const gradeCol = config.primaryGradeColumn;
  const prevCol =
    profiles.find(
      (p) => p.included && p.kind === 'numeric' && p.semanticRole === 'previous_grade' && p.name !== gradeCol
    )?.name ?? null;

  const validEntries: Array<{ idx: number; row: CleanRow; grade: number; prev: number | null }> = [];
  for (let i = 0; i < rows.length; i++) {
    const g = rows[i][gradeCol];
    if (typeof g === 'number' && Number.isFinite(g)) {
      const pVal = prevCol ? rows[i][prevCol] : null;
      validEntries.push({
        idx: i + 1,
        row: rows[i],
        grade: g,
        prev: typeof pVal === 'number' && Number.isFinite(pVal) ? pVal : null,
      });
    }
  }

  if (validEntries.length === 0) {
    return {
      totalEvaluated: 0,
      q1: 0,
      q3: 0,
      iqr: 0,
      lowerFence: 0,
      upperFence: 0,
      mean: 0,
      stdDev: 0,
      lowOutlierCount: 0,
      highOutlierCount: 0,
      zScoreAnomalyCount: 0,
      steepDropCount: 0,
      previousGradeCol: prevCol,
      flagged: [],
    };
  }

  const sorted = validEntries.map((e) => e.grade).sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const variance =
    sorted.length > 1
      ? sorted.reduce((a, v) => a + (v - mean) ** 2, 0) / (sorted.length - 1)
      : 0;
  const stdDev = Math.sqrt(variance);
  const gradeSpan = Math.max(sorted[sorted.length - 1] - sorted[0], 1);
  const dropCutoff = (dropThresholdPct / 100) * gradeSpan;

  let lowOutlierCount = 0;
  let highOutlierCount = 0;
  let zScoreAnomalyCount = 0;
  let steepDropCount = 0;
  const flagged: FlaggedRecord[] = [];

  for (const e of validEntries) {
    const zScore = stdDev > 0 ? (e.grade - mean) / stdDev : 0;
    const iqrFlag: FlaggedRecord['iqrFlag'] =
      e.grade < lowerFence ? 'Low Outlier' : e.grade > upperFence ? 'High Outlier' : null;
    const zFlag = Math.abs(zScore) >= zThreshold;
    const gradeDrop = e.prev !== null ? e.grade - e.prev : null;
    const dropFlag = gradeDrop !== null && gradeDrop <= -dropCutoff;

    if (iqrFlag === 'Low Outlier') lowOutlierCount++;
    if (iqrFlag === 'High Outlier') highOutlierCount++;
    if (zFlag) zScoreAnomalyCount++;
    if (dropFlag) steepDropCount++;

    const reasons: string[] = [];
    if (iqrFlag) reasons.push(`IQR ${iqrFlag}`);
    if (zFlag) reasons.push(`Z-Score ${zScore.toFixed(2)}`);
    if (dropFlag && gradeDrop !== null) {
      reasons.push(`Drop ${gradeDrop.toFixed(1)} vs ${prevCol}`);
    }
    if (
      config.performanceTierMode !== 'none' &&
      e.grade < config.lowThreshold &&
      reasons.length > 0
    ) {
      reasons.push(`Below Cutoff (${config.lowThreshold})`);
    }

    if (reasons.length > 0) {
      const isNegativeSignal =
        iqrFlag === 'Low Outlier' ||
        dropFlag ||
        (zFlag && zScore < 0);
      const severity: FlaggedRecord['severity'] =
        isNegativeSignal && reasons.length >= 2
          ? 'High Risk'
          : isNegativeSignal
          ? 'Watch'
          : 'High Outlier';

      flagged.push({
        rowIndex: e.idx,
        row: e.row,
        grade: e.grade,
        zScore,
        iqrFlag,
        zFlag,
        gradeDrop,
        dropFlag,
        riskReasons: reasons,
        severity,
      });
    }
  }

  // Sort highest-risk / lowest grades first
  flagged.sort((a, b) => {
    const sevRank = (s: FlaggedRecord['severity']) =>
      s === 'High Risk' ? 0 : s === 'Watch' ? 1 : 2;
    return sevRank(a.severity) - sevRank(b.severity) || a.grade - b.grade;
  });

  return {
    totalEvaluated: validEntries.length,
    q1,
    q3,
    iqr,
    lowerFence,
    upperFence,
    mean,
    stdDev,
    lowOutlierCount,
    highOutlierCount,
    zScoreAnomalyCount,
    steepDropCount,
    previousGradeCol: prevCol,
    flagged,
  };
}

/* ============================================================================
 * 4. CLIENT-SIDE MACHINE LEARNING REGRESSION & FORECAST SIMULATOR
 *    Ridge-regularized OLS with One-Hot Categorical Encoding & 80/20 Validation
 * ============================================================================ */

export interface NumericFeatureMeta {
  kind: 'numeric';
  column: string;
  mean: number;
  std: number;
  min: number;
  max: number;
  step: number;
}

export interface CategoricalFeatureMeta {
  kind: 'categorical';
  column: string;
  categories: string[];
  baselineCategory: string;
}

export type ModelFeatureMeta = NumericFeatureMeta | CategoricalFeatureMeta;

interface EncodedTerm {
  featureCol: string;
  label: string;
  kind: 'numeric' | 'categorical';
  categoryValue?: string;
  weight: number;
  standardizedImportance: number;
}

export interface TrainedGradeModel {
  targetColumn: string;
  features: ModelFeatureMeta[];
  intercept: number;
  terms: EncodedTerm[];
  trainN: number;
  testN: number;
  trainR2: number;
  testR2: number;
  rmse: number;
  mae: number;
  targetMean: number;
  targetMin: number;
  targetMax: number;
  actualVsPredicted: Array<{ actual: number; predicted: number; residual: number }>;
  featureImportance: Array<{ feature: string; importance: number; direction: 'positive' | 'negative' | 'mixed' }>;
}

export interface ForecastOutput {
  predictedGrade: number;
  clampedGrade: number;
  ciLow: number;
  ciHigh: number;
  deltaVsMean: number;
  contributions: Array<{ feature: string; effect: number; inputDisplay: string }>;
}

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    // Partial pivoting
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-12) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

function computeR2(actuals: number[], preds: number[]): number {
  if (actuals.length < 2) return 0;
  const mean = actuals.reduce((s, v) => s + v, 0) / actuals.length;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < actuals.length; i++) {
    ssTot += (actuals[i] - mean) ** 2;
    ssRes += (actuals[i] - preds[i]) ** 2;
  }
  if (ssTot === 0) return 0;
  return 1 - ssRes / ssTot;
}

export function trainGradePredictionModel(
  rows: CleanRow[],
  targetColumn: string,
  selectedColumns: string[],
  profiles: ColumnProfile[]
): TrainedGradeModel | null {
  if (!targetColumn || selectedColumns.length === 0) return null;

  const profileMap = new Map(profiles.map((p) => [p.name, p]));
  const activeFeatures: ModelFeatureMeta[] = [];

  // Filter rows with valid target + valid numeric features
  const validRows = rows.filter((r) => {
    const y = r[targetColumn];
    return typeof y === 'number' && Number.isFinite(y);
  });

  if (validRows.length < 10) return null;

  // Build feature metadata
  for (const col of selectedColumns) {
    if (col === targetColumn) continue;
    const prof = profileMap.get(col);
    if (!prof) continue;

    if (prof.kind === 'numeric') {
      const nums: number[] = [];
      for (const r of validRows) {
        const v = r[col];
        if (typeof v === 'number' && Number.isFinite(v)) nums.push(v);
      }
      if (nums.length < 5) continue;
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      if (min === max) continue;
      const mean = nums.reduce((s, v) => s + v, 0) / nums.length;
      const std = Math.sqrt(
        nums.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(nums.length - 1, 1)
      );
      const span = max - min;
      const step = span <= 5 ? 0.1 : span <= 25 ? 0.5 : 1;
      activeFeatures.push({
        kind: 'numeric',
        column: col,
        mean,
        std: std > 0 ? std : 1,
        min,
        max,
        step,
      });
    } else if (prof.kind === 'categorical') {
      const counts = new Map<string, number>();
      for (const r of validRows) {
        const v = r[col];
        const s = v === null || v === undefined || String(v).trim() === '' ? '(Blank)' : String(v);
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
      const cats = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([k]) => k);
      if (cats.length < 2) continue;
      activeFeatures.push({
        kind: 'categorical',
        column: col,
        categories: cats,
        baselineCategory: cats[0],
      });
    }
  }

  if (activeFeatures.length === 0) return null;

  // Build design matrix column schema: [1 (intercept), ...encodedTerms]
  const termSpecs: Array<{
    featureCol: string;
    label: string;
    kind: 'numeric' | 'categorical';
    categoryValue?: string;
    numericMeta?: NumericFeatureMeta;
  }> = [];

  for (const f of activeFeatures) {
    if (f.kind === 'numeric') {
      termSpecs.push({
        featureCol: f.column,
        label: f.column,
        kind: 'numeric',
        numericMeta: f,
      });
    } else {
      for (const cat of f.categories) {
        if (cat === f.baselineCategory) continue;
        termSpecs.push({
          featureCol: f.column,
          label: `${f.column} = ${cat}`,
          kind: 'categorical',
          categoryValue: cat,
        });
      }
    }
  }

  const encodeRow = (row: CleanRow): number[] => {
    const vec: number[] = [1];
    for (const spec of termSpecs) {
      if (spec.kind === 'numeric' && spec.numericMeta) {
        const raw = row[spec.featureCol];
        const v =
          typeof raw === 'number' && Number.isFinite(raw) ? raw : spec.numericMeta.mean;
        // Standardize numeric features for numerical stability & direct weight comparison
        vec.push((v - spec.numericMeta.mean) / spec.numericMeta.std);
      } else {
        const raw = row[spec.featureCol];
        const s =
          raw === null || raw === undefined || String(raw).trim() === '' ? '(Blank)' : String(raw);
        vec.push(s === spec.categoryValue ? 1 : 0);
      }
    }
    return vec;
  };

  // Deterministic 80/20 train/test split (every 5th row goes to holdout test set)
  const trainX: number[][] = [];
  const trainY: number[] = [];
  const testX: number[][] = [];
  const testY: number[] = [];

  for (let i = 0; i < validRows.length; i++) {
    const x = encodeRow(validRows[i]);
    const y = validRows[i][targetColumn] as number;
    if (i % 5 === 4 && validRows.length >= 15) {
      testX.push(x);
      testY.push(y);
    } else {
      trainX.push(x);
      trainY.push(y);
    }
  }

  const p = termSpecs.length + 1;
  const XtX: number[][] = Array.from({ length: p }, () => Array(p).fill(0));
  const XtY: number[] = Array(p).fill(0);

  for (let i = 0; i < trainX.length; i++) {
    const xi = trainX[i];
    const yi = trainY[i];
    for (let r = 0; r < p; r++) {
      XtY[r] += xi[r] * yi;
      for (let c = r; c < p; c++) {
        XtX[r][c] += xi[r] * xi[c];
      }
    }
  }
  for (let r = 0; r < p; r++) {
    for (let c = 0; c < r; c++) {
      XtX[r][c] = XtX[c][r];
    }
  }

  // Mild Ridge L2 regularization on non-intercept terms prevents collinearity singularities
  const lambda = 0.05;
  for (let d = 1; d < p; d++) {
    XtX[d][d] += lambda;
  }

  const weights = solveLinearSystem(XtX, XtY);
  if (!weights) return null;

  const predictVec = (x: number[]): number => {
    let sum = 0;
    for (let j = 0; j < weights.length; j++) sum += weights[j] * x[j];
    return sum;
  };

  const trainPreds = trainX.map(predictVec);
  const evalX = testX.length >= 3 ? testX : trainX;
  const evalY = testY.length >= 3 ? testY : trainY;
  const evalPreds = evalX.map(predictVec);

  const trainR2 = computeR2(trainY, trainPreds);
  const testR2 = computeR2(evalY, evalPreds);

  let sqErr = 0;
  let absErr = 0;
  for (let i = 0; i < evalY.length; i++) {
    const err = evalY[i] - evalPreds[i];
    sqErr += err * err;
    absErr += Math.abs(err);
  }
  const rmse = Math.sqrt(sqErr / Math.max(evalY.length, 1));
  const mae = absErr / Math.max(evalY.length, 1);

  const allY = validRows.map((r) => r[targetColumn] as number);
  const targetMean = allY.reduce((s, v) => s + v, 0) / allY.length;
  const targetMin = Math.min(...allY);
  const targetMax = Math.max(...allY);

  const terms: EncodedTerm[] = termSpecs.map((spec, idx) => {
    const w = weights[idx + 1];
    return {
      featureCol: spec.featureCol,
      label: spec.label,
      kind: spec.kind,
      categoryValue: spec.categoryValue,
      weight: w,
      standardizedImportance: Math.abs(w),
    };
  });

  // Aggregate feature importance per parent feature column
  const importanceByCol = new Map<string, { score: number; pos: boolean; neg: boolean }>();
  for (const t of terms) {
    const cur = importanceByCol.get(t.featureCol) ?? { score: 0, pos: false, neg: false };
    cur.score = Math.max(cur.score, Math.abs(t.weight));
    if (t.weight > 0.001) cur.pos = true;
    if (t.weight < -0.001) cur.neg = true;
    importanceByCol.set(t.featureCol, cur);
  }

  const totalImp = Array.from(importanceByCol.values()).reduce((s, v) => s + v.score, 0) || 1;
  const featureImportance = Array.from(importanceByCol.entries())
    .map(([feature, info]) => ({
      feature,
      importance: (info.score / totalImp) * 100,
      direction: (info.pos && info.neg
        ? 'mixed'
        : info.pos
        ? 'positive'
        : 'negative') as 'positive' | 'negative' | 'mixed',
    }))
    .sort((a, b) => b.importance - a.importance);

  // Sample up to 240 actual vs predicted points for clean diagnostic chart
  const stride = evalY.length > 240 ? Math.ceil(evalY.length / 240) : 1;
  const actualVsPredicted = evalY
    .map((actual, i) => ({
      actual: Number(actual.toFixed(2)),
      predicted: Number(evalPreds[i].toFixed(2)),
      residual: Number((actual - evalPreds[i]).toFixed(2)),
    }))
    .filter((_, i) => i % stride === 0);

  return {
    targetColumn,
    features: activeFeatures,
    intercept: weights[0],
    terms,
    trainN: trainY.length,
    testN: testY.length,
    trainR2,
    testR2,
    rmse,
    mae,
    targetMean,
    targetMin,
    targetMax,
    actualVsPredicted,
    featureImportance,
  };
}

export function forecastStudentGrade(
  model: TrainedGradeModel,
  inputs: Record<string, number | string>
): ForecastOutput {
  let pred = model.intercept;
  const contributions: ForecastOutput['contributions'] = [];

  for (const feat of model.features) {
    if (feat.kind === 'numeric') {
      const rawVal = inputs[feat.column];
      const numVal = typeof rawVal === 'number' && Number.isFinite(rawVal) ? rawVal : feat.mean;
      const z = (numVal - feat.mean) / feat.std;
      const term = model.terms.find((t) => t.featureCol === feat.column && t.kind === 'numeric');
      const effect = term ? term.weight * z : 0;
      pred += effect;
      contributions.push({
        feature: feat.column,
        effect,
        inputDisplay: Number.isInteger(numVal) ? String(numVal) : numVal.toFixed(1),
      });
    } else {
      const selectedCat = String(inputs[feat.column] ?? feat.baselineCategory);
      const term = model.terms.find(
        (t) =>
          t.featureCol === feat.column &&
          t.kind === 'categorical' &&
          t.categoryValue === selectedCat
      );
      const effect = term ? term.weight : 0;
      pred += effect;
      contributions.push({
        feature: feat.column,
        effect,
        inputDisplay: selectedCat,
      });
    }
  }

  const clampedGrade = Math.max(model.targetMin, Math.min(model.targetMax, pred));
  const margin = 1.96 * model.rmse;
  const ciLow = Math.max(model.targetMin, clampedGrade - margin);
  const ciHigh = Math.min(model.targetMax, clampedGrade + margin);

  contributions.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));

  return {
    predictedGrade: pred,
    clampedGrade,
    ciLow,
    ciHigh,
    deltaVsMean: clampedGrade - model.targetMean,
    contributions,
  };
}
