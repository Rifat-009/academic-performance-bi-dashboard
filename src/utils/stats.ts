import type {
  CleanRow,
  CleaningConfig,
  ColumnProfile,
  FilterState,
  PerformanceCategory,
} from '../types/analytics';
import { classifyPerformance, quantile } from './datasetEngine';

export interface SummaryMetrics {
  totalRecords: number;
  distinctStudents: number | null;
  validGradeCount: number;
  avgGrade: number | null;
  maxGrade: number | null;
  minGrade: number | null;
  medianGrade: number | null;
  stdDevGrade: number | null;
  q1Grade: number | null;
  q3Grade: number | null;
  highCount: number;
  highPct: number;
  modCount: number;
  modPct: number;
  lowCount: number;
  lowPct: number;
  tiersEnabled: boolean;
}

export interface GroupSummary {
  group: string;
  count: number;
  distinctStudents: number | null;
  pctOfTotal: number;
  avgGrade: number;
  medianGrade: number;
  minGrade: number;
  maxGrade: number;
  stdDev: number;
  q1: number;
  q3: number;
  lowerWhisker: number;
  upperWhisker: number;
  outliers: number[];
  highCount: number;
  highPct: number;
  modCount: number;
  modPct: number;
  lowCount: number;
  lowPct: number;
}

export interface HistogramBin {
  label: string;
  min: number;
  max: number;
  count: number;
  pct: number;
  avgGrade: number;
  dominantTier: PerformanceCategory | null;
}

export interface CorrelationPair {
  colX: string;
  colY: string;
  r: number | null;
  rSquared: number | null;
  slope: number | null;
  intercept: number | null;
  n: number;
}

export function applyFilters(rows: CleanRow[], filters: FilterState): CleanRow[] {
  const slicerEntries = Object.entries(filters.slicers).filter(([, vals]) => vals.length > 0);
  const cross = filters.crossFilter;

  if (slicerEntries.length === 0 && !cross) return rows;

  return rows.filter((row) => {
    for (const [col, allowed] of slicerEntries) {
      const val = row[col];
      const strVal = val === null || val === undefined ? '(Blank)' : String(val);
      if (!allowed.includes(strVal)) return false;
    }
    if (cross) {
      if (cross.column === '__PERFORMANCE_TIER__') {
        // Handled separately when tier is computed on row, or attached via helper
        return true;
      }
      const val = row[cross.column];
      const strVal = val === null || val === undefined ? '(Blank)' : String(val);
      if (strVal !== cross.value) return false;
    }
    return true;
  });
}

export function applyAllFilters(
  rows: CleanRow[],
  filters: FilterState,
  config: CleaningConfig
): CleanRow[] {
  const base = applyFilters(rows, filters);
  if (filters.crossFilter?.column === '__PERFORMANCE_TIER__') {
    const targetTier = filters.crossFilter.value;
    return base.filter((r) => {
      const g = config.primaryGradeColumn ? r[config.primaryGradeColumn] : null;
      const tier = classifyPerformance(typeof g === 'number' ? g : null, config);
      return tier === targetTier;
    });
  }
  return base;
}

export function computeSummaryMetrics(rows: CleanRow[], config: CleaningConfig): SummaryMetrics {
  const totalRecords = rows.length;
  let distinctStudents: number | null = null;

  if (config.studentIdColumn) {
    const ids = new Set<string>();
    for (const r of rows) {
      const v = r[config.studentIdColumn];
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        ids.add(String(v));
      }
    }
    distinctStudents = ids.size;
  }

  const grades: number[] = [];
  let highCount = 0;
  let modCount = 0;
  let lowCount = 0;
  const tiersEnabled = config.performanceTierMode !== 'none' && Boolean(config.primaryGradeColumn);

  for (const r of rows) {
    if (!config.primaryGradeColumn) continue;
    const g = r[config.primaryGradeColumn];
    if (typeof g === 'number' && Number.isFinite(g)) {
      grades.push(g);
      if (tiersEnabled) {
        const tier = classifyPerformance(g, config);
        if (tier === 'High Performance') highCount++;
        else if (tier === 'Moderate Performance') modCount++;
        else if (tier === 'Low Performance') lowCount++;
      }
    }
  }

  const validGradeCount = grades.length;
  if (validGradeCount === 0) {
    return {
      totalRecords,
      distinctStudents,
      validGradeCount: 0,
      avgGrade: null,
      maxGrade: null,
      minGrade: null,
      medianGrade: null,
      stdDevGrade: null,
      q1Grade: null,
      q3Grade: null,
      highCount: 0,
      highPct: 0,
      modCount: 0,
      modPct: 0,
      lowCount: 0,
      lowPct: 0,
      tiersEnabled,
    };
  }

  grades.sort((a, b) => a - b);
  const sum = grades.reduce((acc, n) => acc + n, 0);
  const avgGrade = sum / validGradeCount;
  const minGrade = grades[0];
  const maxGrade = grades[validGradeCount - 1];
  const medianGrade = quantile(grades, 0.5);
  const q1Grade = quantile(grades, 0.25);
  const q3Grade = quantile(grades, 0.75);
  const variance =
    validGradeCount > 1
      ? grades.reduce((acc, n) => acc + (n - avgGrade) ** 2, 0) / (validGradeCount - 1)
      : 0;
  const stdDevGrade = Math.sqrt(variance);

  return {
    totalRecords,
    distinctStudents,
    validGradeCount,
    avgGrade,
    maxGrade,
    minGrade,
    medianGrade,
    stdDevGrade,
    q1Grade,
    q3Grade,
    highCount,
    highPct: (highCount / validGradeCount) * 100,
    modCount,
    modPct: (modCount / validGradeCount) * 100,
    lowCount,
    lowPct: (lowCount / validGradeCount) * 100,
    tiersEnabled,
  };
}

export function buildGradeHistogram(
  rows: CleanRow[],
  config: CleaningConfig,
  binCount = 10
): HistogramBin[] {
  if (!config.primaryGradeColumn) return [];
  const grades: number[] = [];
  for (const r of rows) {
    const v = r[config.primaryGradeColumn];
    if (typeof v === 'number' && Number.isFinite(v)) grades.push(v);
  }
  if (grades.length === 0) return [];

  const min = Math.min(...grades);
  const max = Math.max(...grades);
  if (min === max) {
    return [
      {
        label: formatNum(min),
        min,
        max,
        count: grades.length,
        pct: 100,
        avgGrade: min,
        dominantTier: classifyPerformance(min, config),
      },
    ];
  }

  const effectiveBins = Math.max(4, Math.min(binCount, Math.ceil(Math.sqrt(grades.length))));
  const rawStep = (max - min) / effectiveBins;
  // Choose a clean step
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const niceMultiples = [1, 2, 2.5, 5, 10];
  const step =
    niceMultiples.map((m) => m * magnitude).find((s) => s >= rawStep) ?? rawStep;

  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const numBins = Math.max(1, Math.min(16, Math.ceil((end - start) / step)));

  const bins: Array<{ min: number; max: number; values: number[] }> = [];
  for (let i = 0; i < numBins; i++) {
    bins.push({
      min: Number((start + i * step).toFixed(4)),
      max: Number((start + (i + 1) * step).toFixed(4)),
      values: [],
    });
  }

  for (const g of grades) {
    let idx = Math.floor((g - start) / step);
    if (idx >= bins.length) idx = bins.length - 1;
    if (idx < 0) idx = 0;
    bins[idx].values.push(g);
  }

  const total = grades.length;
  return bins
    .filter((b) => b.values.length > 0 || bins.length <= 12)
    .map((b) => {
      const count = b.values.length;
      const avg = count > 0 ? b.values.reduce((a, v) => a + v, 0) / count : (b.min + b.max) / 2;
      const decimals = step < 1 ? 1 : 0;
      const label = `${b.min.toFixed(decimals)}–${b.max.toFixed(decimals)}`;
      return {
        label,
        min: b.min,
        max: b.max,
        count,
        pct: total > 0 ? (count / total) * 100 : 0,
        avgGrade: avg,
        dominantTier: classifyPerformance(avg, config),
      };
    });
}

export function computeGroupStats(
  rows: CleanRow[],
  groupCol: string,
  config: CleaningConfig,
  maxGroups = 15
): GroupSummary[] {
  if (!config.primaryGradeColumn || !groupCol) return [];

  const buckets = new Map<string, { grades: number[]; ids: Set<string>; totalRows: number }>();

  for (const r of rows) {
    const rawGroup = r[groupCol];
    const group =
      rawGroup === null || rawGroup === undefined || String(rawGroup).trim() === ''
        ? '(Blank)'
        : String(rawGroup);
    const grade = r[config.primaryGradeColumn];
    if (typeof grade !== 'number' || !Number.isFinite(grade)) continue;

    let entry = buckets.get(group);
    if (!entry) {
      entry = { grades: [], ids: new Set<string>(), totalRows: 0 };
      buckets.set(group, entry);
    }
    entry.grades.push(grade);
    entry.totalRows++;
    if (config.studentIdColumn) {
      const idVal = r[config.studentIdColumn];
      if (idVal !== null && idVal !== undefined) entry.ids.add(String(idVal));
    }
  }

  const grandTotal = Array.from(buckets.values()).reduce((acc, b) => acc + b.grades.length, 0);

  const results: GroupSummary[] = [];
  for (const [group, entry] of buckets.entries()) {
    const sorted = [...entry.grades].sort((a, b) => a - b);
    const count = sorted.length;
    const sum = sorted.reduce((a, b) => a + b, 0);
    const avgGrade = sum / count;
    const medianGrade = quantile(sorted, 0.5);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;

    const nonOutliers = sorted.filter((v) => v >= lowerFence && v <= upperFence);
    const outliers = sorted.filter((v) => v < lowerFence || v > upperFence);
    const lowerWhisker = nonOutliers.length > 0 ? nonOutliers[0] : sorted[0];
    const upperWhisker =
      nonOutliers.length > 0 ? nonOutliers[nonOutliers.length - 1] : sorted[count - 1];

    const variance =
      count > 1 ? sorted.reduce((acc, n) => acc + (n - avgGrade) ** 2, 0) / (count - 1) : 0;
    const stdDev = Math.sqrt(variance);

    let highCount = 0;
    let modCount = 0;
    let lowCount = 0;
    for (const g of sorted) {
      const tier = classifyPerformance(g, config);
      if (tier === 'High Performance') highCount++;
      else if (tier === 'Moderate Performance') modCount++;
      else if (tier === 'Low Performance') lowCount++;
    }

    results.push({
      group,
      count,
      distinctStudents: config.studentIdColumn ? entry.ids.size : null,
      pctOfTotal: grandTotal > 0 ? (count / grandTotal) * 100 : 0,
      avgGrade,
      medianGrade,
      minGrade: sorted[0],
      maxGrade: sorted[count - 1],
      stdDev,
      q1,
      q3,
      lowerWhisker,
      upperWhisker,
      outliers,
      highCount,
      highPct: (highCount / count) * 100,
      modCount,
      modPct: (modCount / count) * 100,
      lowCount,
      lowPct: (lowCount / count) * 100,
    });
  }

  return results.sort((a, b) => b.avgGrade - a.avgGrade).slice(0, maxGroups);
}

export function computeCorrelationPair(
  rows: CleanRow[],
  colX: string,
  colY: string
): CorrelationPair {
  const xs: number[] = [];
  const ys: number[] = [];

  for (const r of rows) {
    const x = r[colX];
    const y = r[colY];
    if (
      typeof x === 'number' &&
      Number.isFinite(x) &&
      typeof y === 'number' &&
      Number.isFinite(y)
    ) {
      xs.push(x);
      ys.push(y);
    }
  }

  const n = xs.length;
  if (n < 3) {
    return { colX, colY, r: null, rSquared: null, slope: null, intercept: null, n };
  }

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let cov = 0;
  let varX = 0;
  let varY = 0;

  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }

  if (varX === 0 || varY === 0) {
    return { colX, colY, r: 0, rSquared: 0, slope: 0, intercept: meanY, n };
  }

  const r = Math.max(-1, Math.min(1, cov / Math.sqrt(varX * varY)));
  const slope = cov / varX;
  const intercept = meanY - slope * meanX;

  return {
    colX,
    colY,
    r,
    rSquared: r * r,
    slope,
    intercept,
    n,
  };
}

export function getCategorizableColumns(
  profiles: ColumnProfile[],
  hasDerivedAgeGroup: boolean
): string[] {
  const cols = profiles
    .filter(
      (p) =>
        p.included &&
        p.semanticRole !== 'pii' &&
        p.semanticRole !== 'student_id' &&
        ((p.kind === 'categorical' && p.uniqueCount >= 2 && p.uniqueCount <= 40) ||
          (p.kind === 'date' && p.uniqueCount >= 2 && p.uniqueCount <= 24) ||
          (p.kind === 'numeric' && p.uniqueCount >= 2 && p.uniqueCount <= 8 && p.semanticRole !== 'grade'))
    )
    .map((p) => p.name);

  if (hasDerivedAgeGroup && !cols.includes('Age Group')) {
    cols.push('Age Group');
  }
  return cols;
}

export function formatNum(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) && decimals === 0
    ? val.toLocaleString()
    : val.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
}

export function formatPct(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toFixed(decimals)}%`;
}

export function getDynamicTitle(
  baseTitle: string,
  filters: FilterState
): string {
  const parts: string[] = [];
  for (const [col, vals] of Object.entries(filters.slicers)) {
    if (vals.length === 1) parts.push(`${col}: ${vals[0]}`);
    else if (vals.length > 1) parts.push(`${col}: ${vals.length} selected`);
  }
  if (filters.crossFilter) {
    const colLabel =
      filters.crossFilter.column === '__PERFORMANCE_TIER__'
        ? 'Category'
        : filters.crossFilter.column;
    parts.push(`${colLabel}: ${filters.crossFilter.value}`);
  }
  return parts.length > 0 ? `${baseTitle} — ${parts.join(' · ')}` : baseTitle;
}

export function describeCorrelationStrength(r: number | null): string {
  if (r === null) return 'Insufficient data';
  const abs = Math.abs(r);
  const dir = r >= 0 ? 'positive' : 'negative';
  if (abs >= 0.7) return `Strong ${dir} association`;
  if (abs >= 0.4) return `Moderate ${dir} association`;
  if (abs >= 0.2) return `Weak ${dir} association`;
  return 'Negligible linear association';
}
