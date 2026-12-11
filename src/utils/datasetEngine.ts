import * as XLSX from 'xlsx';
import type {
  CleanRow,
  CleaningConfig,
  CleaningReport,
  ColumnKind,
  ColumnProfile,
  DatasetState,
  PerformanceCategory,
  RawRow,
  RawValue,
  SemanticRole,
} from '../types/analytics';

export const DERIVED_AGE_GROUP_COL = 'Age Group';

const NULL_TOKENS = new Set([
  '',
  'null',
  'na',
  'n/a',
  'nan',
  'none',
  'undefined',
  '-',
  '--',
  'missing',
]);

export function isNullish(val: RawValue): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  if (typeof val === 'string') {
    return NULL_TOKENS.has(val.trim().toLowerCase());
  }
  return false;
}

export function parseNumeric(val: RawValue): number | null {
  if (val === null || val === undefined || typeof val === 'boolean') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (val instanceof Date) return null;
  const cleaned = String(val).trim().replace(/,/g, '').replace(/%$/, '');
  if (!cleaned || NULL_TOKENS.has(cleaned.toLowerCase())) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function isLikelyDateString(val: string): boolean {
  const s = val.trim();
  if (s.length < 6 || s.length > 32) return false;
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(s)) return true;
  if (/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(s)) return true;
  return false;
}

export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function detectSemanticRole(colName: string, kind: ColumnKind, uniqueRatio: number): SemanticRole {
  const n = colName.toLowerCase().replace(/[^a-z0-9]+/g, '_');

  // PII detection for safe drill-through masking
  if (
    /(^|_)(first_name|last_name|full_name|student_name|email|mail|phone|mobile|address|ssn|national_id)(_|$)/.test(
      n
    ) ||
    n === 'name'
  ) {
    return 'pii';
  }

  // Student identifier
  if (
    /(^|_)(student_id|studentid|stud_id|roll_no|roll_number|roll|matric|admission_id|reg_no|registration_id|learner_id|user_id)(_|$)/.test(
      n
    ) ||
    (n === 'id' && uniqueRatio > 0.5)
  ) {
    return 'student_id';
  }

  // Previous / prior grades
  if (
    kind === 'numeric' &&
    /(prev|prior|past|previous|g1|g2|midterm|initial|baseline|entry).*?(grade|score|gpa|mark|result|avg)?/.test(
      n
    ) &&
    (/(grade|score|gpa|mark|result|g1|g2|midterm)/.test(n))
  ) {
    return 'previous_grade';
  }

  // Primary academic grade candidates
  if (
    kind === 'numeric' &&
    /(final_grade|final_score|g3|grade|gpa|cgpa|exam_score|total_score|overall_score|academic_score|marks|score|percentage|avg_score|math_score|reading_score|writing_score|result)/.test(
      n
    )
  ) {
    return 'grade';
  }

  if (/(^|_)(gender|sex)(_|$)/.test(n)) return 'gender';
  if (/(^|_)(age|student_age|age_years|age_group)(_|$)/.test(n)) return 'age';
  if (/(school|institution|campus|college|faculty|department|university|academy|branch)/.test(n))
    return 'school';
  if (/(subject|course|module|major|program|discipline|class_name|track|stream)/.test(n))
    return 'subject';
  if (/(semester|term|academic_year|year|period|cohort|quarter|session|intake)/.test(n))
    return 'period';
  if (/(study_time|studytime|study_hours|hours_studied|weekly_study|prep_time|homework)/.test(n))
    return 'study_time';
  if (/(attendance|absences|absence|present|days_attended|attendance_rate)/.test(n))
    return 'attendance';
  if (/(parent|mother|father|medu|fedu|guardian|family_edu|parental_education)/.test(n))
    return 'parent_edu';
  if (/(internet|wifi|broadband|online_access|computer|device)/.test(n)) return 'internet';

  return 'other';
}

function titleCaseCategory(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  // Preserve short uppercase codes like "M", "F", "GP", "MS", "STEM", "CS", "GPA"
  if (trimmed.length <= 4 && trimmed === trimmed.toUpperCase() && /^[A-Z0-9-]+$/.test(trimmed)) {
    return trimmed;
  }
  return trimmed
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export function computeScaleThresholds(values: number[]): {
  highThreshold: number;
  lowThreshold: number;
  description: string;
} {
  if (values.length === 0) {
    return { highThreshold: 80, lowThreshold: 60, description: 'Default 0–100 threshold (≥80 High, <60 Low)' };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];

  if (min >= 0 && max <= 4.05 && max > 1.5) {
    return {
      highThreshold: 3.3,
      lowThreshold: 2.0,
      description: '4.0 GPA scale (High ≥ 3.30, Moderate 2.00–3.29, Low < 2.00)',
    };
  }
  if (min >= 0 && max <= 5.05 && max > 4.05) {
    return {
      highThreshold: 4.0,
      lowThreshold: 2.5,
      description: '5.0 scale (High ≥ 4.00, Moderate 2.50–3.99, Low < 2.50)',
    };
  }
  if (min >= 0 && max <= 20.5 && max > 5.05) {
    return {
      highThreshold: 15,
      lowThreshold: 10,
      description: '0–20 academic scale (High ≥ 15.0, Moderate 10.0–14.9, Low < 10.0)',
    };
  }
  if (min >= 0 && max <= 100.5 && max > 20.5) {
    return {
      highThreshold: 80,
      lowThreshold: 60,
      description: '0–100 percentage scale (High ≥ 80.0, Moderate 60.0–79.9, Low < 60.0)',
    };
  }

  const q1 = Number(quantile(sorted, 0.25).toFixed(2));
  const q3 = Number(quantile(sorted, 0.75).toFixed(2));
  return {
    highThreshold: q3,
    lowThreshold: q1,
    description: `Quartile thresholds (High ≥ Q3 ${q3}, Low < Q1 ${q1})`,
  };
}

export function classifyPerformance(
  grade: number | null,
  config: CleaningConfig
): PerformanceCategory | null {
  if (grade === null || config.performanceTierMode === 'none') return null;
  if (grade >= config.highThreshold) return 'High Performance';
  if (grade < config.lowThreshold) return 'Low Performance';
  return 'Moderate Performance';
}

export function bucketAge(age: number): string {
  if (age < 16) return 'Under 16';
  if (age <= 17) return '16–17';
  if (age <= 19) return '18–19';
  if (age <= 21) return '20–21';
  if (age <= 24) return '22–24';
  return '25+';
}

function inferProfilesFromRaw(
  rawRows: RawRow[],
  columns: string[],
  overrides: Record<string, ColumnKind> = {},
  excludedColumns: string[] = []
): ColumnProfile[] {
  const excludedSet = new Set(excludedColumns);
  const total = rawRows.length;

  return columns.map((col) => {
    const nonNullRaw: RawValue[] = [];
    let numericCount = 0;
    let dateCount = 0;
    const freq = new Map<string, number>();

    for (const row of rawRows) {
      const val = row[col];
      if (isNullish(val)) continue;
      nonNullRaw.push(val);
      const strKey = String(val).trim();
      freq.set(strKey, (freq.get(strKey) ?? 0) + 1);

      if (val instanceof Date || (typeof val === 'string' && isLikelyDateString(val))) {
        dateCount++;
      } else if (parseNumeric(val) !== null) {
        numericCount++;
      }
    }

    const nonNullCount = nonNullRaw.length;
    const missingCount = total - nonNullCount;
    const uniqueCount = freq.size;
    const uniqueRatio = nonNullCount > 0 ? uniqueCount / nonNullCount : 0;

    let inferredKind: ColumnKind = 'categorical';
    if (nonNullCount > 0) {
      if (dateCount / nonNullCount >= 0.85) {
        inferredKind = 'date';
      } else if (numericCount / nonNullCount >= 0.85) {
        inferredKind = 'numeric';
      }
    }

    const tempRole = detectSemanticRole(col, inferredKind, uniqueRatio);
    if (tempRole === 'student_id') {
      inferredKind = 'identifier';
    }

    const kind = overrides[col] ?? inferredKind;
    const semanticRole = detectSemanticRole(col, kind, uniqueRatio);

    let min: number | null = null;
    let max: number | null = null;
    let mean: number | null = null;
    let median: number | null = null;
    let stdDev: number | null = null;
    let q1: number | null = null;
    let q3: number | null = null;

    if (kind === 'numeric') {
      const nums: number[] = [];
      for (const v of nonNullRaw) {
        const parsed = parseNumeric(v);
        if (parsed !== null) nums.push(parsed);
      }
      if (nums.length > 0) {
        nums.sort((a, b) => a - b);
        min = nums[0];
        max = nums[nums.length - 1];
        const sum = nums.reduce((acc, n) => acc + n, 0);
        mean = sum / nums.length;
        median = quantile(nums, 0.5);
        q1 = quantile(nums, 0.25);
        q3 = quantile(nums, 0.75);
        const variance =
          nums.length > 1
            ? nums.reduce((acc, n) => acc + (n - mean!) ** 2, 0) / (nums.length - 1)
            : 0;
        stdDev = Math.sqrt(variance);
      }
    }

    const topValues = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([value, count]) => ({ value, count }));

    return {
      name: col,
      originalName: col,
      kind,
      inferredKind,
      semanticRole,
      nonNullCount,
      missingCount,
      missingPct: total > 0 ? (missingCount / total) * 100 : 0,
      uniqueCount,
      isLikelyUniqueId:
        semanticRole === 'student_id' ||
        (uniqueCount === nonNullCount && nonNullCount >= 10 && kind !== 'numeric'),
      min,
      max,
      mean,
      median,
      stdDev,
      q1,
      q3,
      topValues,
      included: !excludedSet.has(col),
    };
  });
}

function chooseDefaultGradeColumn(profiles: ColumnProfile[]): string {
  // Prioritize explicit grade columns (e.g. final_grade, g3, gpa, exam_score, score)
  const gradeCandidates = profiles.filter((p) => p.kind === 'numeric' && p.semanticRole === 'grade');
  if (gradeCandidates.length > 0) {
    // Prefer names containing final / g3 / overall / total / gpa / exam
    const preferred = gradeCandidates.find((p) =>
      /(final|g3|overall|total|gpa|cgpa|exam|grade)/i.test(p.name)
    );
    return (preferred ?? gradeCandidates[gradeCandidates.length - 1]).name;
  }
  const anyNumeric = profiles.find(
    (p) => p.kind === 'numeric' && p.semanticRole !== 'age' && p.semanticRole !== 'student_id'
  );
  if (anyNumeric) return anyNumeric.name;
  const fallbackNumeric = profiles.find((p) => p.kind === 'numeric');
  return fallbackNumeric ? fallbackNumeric.name : '';
}

function chooseDefaultStudentId(profiles: ColumnProfile[]): string | null {
  const explicitId = profiles.find((p) => p.semanticRole === 'student_id');
  if (explicitId) return explicitId.name;
  return null;
}

export function buildDatasetState(
  fileName: string,
  fileType: 'csv' | 'xlsx',
  sheetName: string,
  rawWorkbookSheets: Record<string, RawRow[]>,
  existingConfig?: Partial<CleaningConfig>
): DatasetState {
  const rawRows = rawWorkbookSheets[sheetName] ?? [];
  const columnSet = new Set<string>();
  for (const row of rawRows) {
    for (const key of Object.keys(row)) {
      if (key && !key.startsWith('__EMPTY')) {
        columnSet.add(key);
      }
    }
  }
  const rawColumns = Array.from(columnSet);

  const initialProfiles = inferProfilesFromRaw(
    rawRows,
    rawColumns,
    existingConfig?.columnTypeOverrides ?? {},
    existingConfig?.excludedColumns ?? []
  );

  const primaryGradeColumn =
    existingConfig?.primaryGradeColumn && rawColumns.includes(existingConfig.primaryGradeColumn)
      ? existingConfig.primaryGradeColumn
      : chooseDefaultGradeColumn(initialProfiles);

  const studentIdColumn =
    existingConfig?.studentIdColumn !== undefined
      ? existingConfig.studentIdColumn && rawColumns.includes(existingConfig.studentIdColumn)
        ? existingConfig.studentIdColumn
        : null
      : chooseDefaultStudentId(initialProfiles);

  // Extract grade values for threshold calculation
  const gradeValues: number[] = [];
  if (primaryGradeColumn) {
    for (const r of rawRows) {
      const n = parseNumeric(r[primaryGradeColumn]);
      if (n !== null) gradeValues.push(n);
    }
  }
  const autoScale = computeScaleThresholds(gradeValues);

  const tierMode = existingConfig?.performanceTierMode ?? 'auto_scale';
  let highThreshold = existingConfig?.highThreshold ?? autoScale.highThreshold;
  let lowThreshold = existingConfig?.lowThreshold ?? autoScale.lowThreshold;
  let tierRuleDescription = autoScale.description;

  if (tierMode === 'quartiles' && gradeValues.length > 0) {
    const sorted = [...gradeValues].sort((a, b) => a - b);
    highThreshold = Number(quantile(sorted, 0.75).toFixed(2));
    lowThreshold = Number(quantile(sorted, 0.25).toFixed(2));
    tierRuleDescription = `Analytical quartiles (High ≥ Q3 ${highThreshold}, Low < Q1 ${lowThreshold})`;
  } else if (tierMode === 'auto_scale') {
    highThreshold = autoScale.highThreshold;
    lowThreshold = autoScale.lowThreshold;
    tierRuleDescription = autoScale.description;
  } else if (tierMode === 'custom') {
    tierRuleDescription = `Custom thresholds (High ≥ ${highThreshold}, Low < ${lowThreshold})`;
  } else {
    tierRuleDescription = 'Performance categories disabled';
  }

  const config: CleaningConfig = {
    trimWhitespace: existingConfig?.trimWhitespace ?? true,
    standardizeCase: existingConfig?.standardizeCase ?? false,
    removeDuplicates: existingConfig?.removeDuplicates ?? true,
    missingNumericStrategy: existingConfig?.missingNumericStrategy ?? 'exclude',
    excludedColumns: existingConfig?.excludedColumns ?? [],
    columnTypeOverrides: existingConfig?.columnTypeOverrides ?? {},
    primaryGradeColumn,
    studentIdColumn,
    performanceTierMode: tierMode,
    highThreshold,
    lowThreshold,
  };

  // Run non-destructive cleaning pipeline
  const kindMap = new Map<string, ColumnKind>(initialProfiles.map((p) => [p.name, p.kind]));
  const medianMap = new Map<string, number | null>(initialProfiles.map((p) => [p.name, p.median]));
  const activeColumns = rawColumns.filter((c) => !config.excludedColumns.includes(c));

  const ageNumericCol = initialProfiles.find(
    (p) => p.included && p.semanticRole === 'age' && p.kind === 'numeric'
  );

  let trimmedCellCount = 0;
  let standardizedCategoryCount = 0;
  let imputedNumericCount = 0;
  let duplicatesDetected = 0;
  let duplicatesRemoved = 0;
  let excludedNullGradeCount = 0;

  // Detect exact duplicates across raw rows
  const seenKeys = new Set<string>();
  const cleanedRows: CleanRow[] = [];

  for (const row of rawRows) {
    const cleanRow: CleanRow = {};
    for (const col of activeColumns) {
      const rawVal = row[col];
      const kind = kindMap.get(col) ?? 'categorical';

      if (isNullish(rawVal)) {
        if (kind === 'numeric' && config.missingNumericStrategy === 'median' && col !== config.primaryGradeColumn) {
          const med = medianMap.get(col);
          if (med !== null && med !== undefined) {
            cleanRow[col] = Number(med.toFixed(2));
            imputedNumericCount++;
          } else {
            cleanRow[col] = null;
          }
        } else {
          cleanRow[col] = null;
        }
        continue;
      }

      if (kind === 'numeric') {
        const parsed = parseNumeric(rawVal);
        cleanRow[col] = parsed;
      } else if (rawVal instanceof Date) {
        cleanRow[col] = rawVal.toISOString().slice(0, 10);
      } else {
        let strVal = String(rawVal);
        if (config.trimWhitespace) {
          const trimmed = strVal.trim().replace(/\s+/g, ' ');
          if (trimmed !== strVal) trimmedCellCount++;
          strVal = trimmed;
        }
        if (config.standardizeCase && kind === 'categorical') {
          const cased = titleCaseCategory(strVal);
          if (cased !== strVal) standardizedCategoryCount++;
          strVal = cased;
        }
        cleanRow[col] = strVal;
      }
    }

    // Check duplicate signature across active columns
    const signature = activeColumns.map((c) => String(cleanRow[c] ?? '')).join('\u0001');
    if (seenKeys.has(signature)) {
      duplicatesDetected++;
      if (config.removeDuplicates) {
        duplicatesRemoved++;
        continue;
      }
    } else {
      seenKeys.add(signature);
    }

    // Handle rows where primary grade is missing
    if (config.primaryGradeColumn && cleanRow[config.primaryGradeColumn] === null) {
      if (config.missingNumericStrategy === 'exclude') {
        excludedNullGradeCount++;
        continue;
      }
    }

    // Add derived Age Group if a real numeric Age column exists
    if (ageNumericCol && typeof cleanRow[ageNumericCol.name] === 'number') {
      cleanRow[DERIVED_AGE_GROUP_COL] = bucketAge(cleanRow[ageNumericCol.name] as number);
    }

    cleanedRows.push(cleanRow);
  }

  // Re-profile on cleaned rows so stats reflect cleaned data
  const cleanedProfiles = inferProfilesFromRaw(
    cleanedRows as RawRow[],
    rawColumns,
    config.columnTypeOverrides,
    config.excludedColumns
  );

  // Check if multiple records per student exist
  let hasMultipleRecordsPerStudent = false;
  if (studentIdColumn) {
    const idSet = new Set<string>();
    let nonNullIds = 0;
    for (const r of cleanedRows) {
      const v = r[studentIdColumn];
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        nonNullIds++;
        idSet.add(String(v));
      }
    }
    hasMultipleRecordsPerStudent = nonNullIds > idSet.size;
  }

  const report: CleaningReport = {
    originalRowCount: rawRows.length,
    cleanedRowCount: cleanedRows.length,
    duplicatesDetected,
    duplicatesRemoved,
    trimmedCellCount,
    standardizedCategoryCount,
    imputedNumericCount,
    excludedNullGradeCount,
  };

  return {
    fileName,
    fileType,
    sheetName,
    availableSheets: Object.keys(rawWorkbookSheets),
    rawWorkbookSheets,
    uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    rawRows,
    rawColumns,
    cleanedRows,
    profiles: cleanedProfiles,
    config,
    report,
    hasDerivedAgeGroup: Boolean(ageNumericCol),
    hasMultipleRecordsPerStudent,
    tierRuleDescription,
  };
}

export async function parseUploadedFile(file: File): Promise<DatasetState> {
  const lower = file.name.toLowerCase();
  const isCsv = lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt');
  const fileType: 'csv' | 'xlsx' = isCsv ? 'csv' : 'xlsx';

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });

  const rawWorkbookSheets: Record<string, RawRow[]> = {};
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<RawRow>(sheet, {
      defval: null,
      raw: true,
    });
    if (rows.length > 0) {
      rawWorkbookSheets[name] = rows;
    }
  }

  const availableSheets = Object.keys(rawWorkbookSheets);
  if (availableSheets.length === 0) {
    throw new Error('The uploaded file contains no readable data rows.');
  }

  const firstSheet = availableSheets[0];
  return buildDatasetState(file.name, fileType, firstSheet, rawWorkbookSheets);
}

export function normalizePublicDatasetUrl(rawInput: string): {
  fetchUrl: string;
  inferredName: string;
  fileType: 'csv' | 'xlsx';
} {
  const trimmed = rawInput.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Please enter a valid http:// or https:// URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP and HTTPS dataset URLs are supported.');
  }

  // Convert standard GitHub blob links to CORS-enabled raw.githubusercontent.com URLs
  if (parsed.hostname === 'github.com' && parsed.pathname.includes('/blob/')) {
    const parts = parsed.pathname.split('/').filter(Boolean);
    const blobIdx = parts.indexOf('blob');
    if (blobIdx >= 2 && parts.length > blobIdx + 2) {
      const owner = parts[0];
      const repo = parts[1];
      const rest = parts.slice(blobIdx + 1).join('/');
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${rest}`;
      const name = parts[parts.length - 1] || 'github_dataset.csv';
      const isXlsx = /\.(xlsx|xls)$/i.test(name);
      return { fetchUrl: rawUrl, inferredName: name, fileType: isXlsx ? 'xlsx' : 'csv' };
    }
  }

  // Convert public Google Sheets view/edit URLs to direct CSV export URL
  if (
    parsed.hostname === 'docs.google.com' &&
    parsed.pathname.includes('/spreadsheets/d/')
  ) {
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match) {
      const sheetId = match[1];
      const gidMatch = parsed.hash.match(/gid=(\d+)/) ?? parsed.search.match(/gid=(\d+)/);
      const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';
      return {
        fetchUrl: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gidParam}`,
        inferredName: `GoogleSheet_${sheetId.slice(0, 8)}.csv`,
        fileType: 'csv',
      };
    }
  }

  const lastSegment = parsed.pathname.split('/').filter(Boolean).pop() ?? 'remote_dataset.csv';
  const cleanName = decodeURIComponent(lastSegment.split('?')[0]) || 'remote_dataset.csv';
  const isXlsx = /\.(xlsx|xls)$/i.test(cleanName);
  return {
    fetchUrl: parsed.toString(),
    inferredName: cleanName.includes('.') ? cleanName : `${cleanName}.csv`,
    fileType: isXlsx ? 'xlsx' : 'csv',
  };
}

export async function parseDatasetFromUrl(rawUrl: string): Promise<DatasetState> {
  const { fetchUrl, inferredName, fileType } = normalizePublicDatasetUrl(rawUrl);

  let response: Response;
  try {
    response = await fetch(fetchUrl, { mode: 'cors' });
  } catch {
    throw new Error(
      'Unable to reach that URL directly from the browser (CORS or network blocked). Use a public GitHub Raw URL, a publicly shared Google Sheet link, or download and upload the file locally.'
    );
  }

  if (!response.ok) {
    throw new Error(
      `Remote server returned HTTP ${response.status}. Confirm the link is publicly accessible without sign-in.`
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('text/html')) {
    throw new Error(
      'The URL returned an HTML webpage instead of CSV/Excel data. For Google Sheets, set sharing to "Anyone with the link" or publish as CSV.'
    );
  }

  const buffer = await response.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });

  const rawWorkbookSheets: Record<string, RawRow[]> = {};
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<RawRow>(sheet, {
      defval: null,
      raw: true,
    });
    if (rows.length > 0) {
      rawWorkbookSheets[name] = rows;
    }
  }

  const availableSheets = Object.keys(rawWorkbookSheets);
  if (availableSheets.length === 0) {
    throw new Error('The remote dataset contained no readable tabular rows.');
  }

  return buildDatasetState(inferredName, fileType, availableSheets[0], rawWorkbookSheets);
}
