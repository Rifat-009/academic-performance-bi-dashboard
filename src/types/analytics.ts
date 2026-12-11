export type RawValue = string | number | boolean | Date | null | undefined;
export type RawRow = Record<string, RawValue>;
export type CleanRow = Record<string, string | number | null>;

export type ColumnKind = 'numeric' | 'categorical' | 'identifier' | 'date';

export type SemanticRole =
  | 'grade'
  | 'previous_grade'
  | 'student_id'
  | 'gender'
  | 'age'
  | 'school'
  | 'subject'
  | 'period'
  | 'study_time'
  | 'attendance'
  | 'parent_edu'
  | 'internet'
  | 'pii'
  | 'other';

export interface ColumnProfile {
  name: string;
  originalName: string;
  kind: ColumnKind;
  inferredKind: ColumnKind;
  semanticRole: SemanticRole;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  isLikelyUniqueId: boolean;
  min: number | null;
  max: number | null;
  mean: number | null;
  median: number | null;
  stdDev: number | null;
  q1: number | null;
  q3: number | null;
  topValues: Array<{ value: string; count: number }>;
  included: boolean;
}

export type PerformanceTierMode = 'auto_scale' | 'quartiles' | 'custom' | 'none';

export type PerformanceCategory =
  | 'High Performance'
  | 'Moderate Performance'
  | 'Low Performance';

export interface CleaningConfig {
  trimWhitespace: boolean;
  standardizeCase: boolean;
  removeDuplicates: boolean;
  missingNumericStrategy: 'exclude' | 'median';
  excludedColumns: string[];
  columnTypeOverrides: Record<string, ColumnKind>;
  primaryGradeColumn: string;
  studentIdColumn: string | null;
  performanceTierMode: PerformanceTierMode;
  highThreshold: number;
  lowThreshold: number;
}

export interface CleaningReport {
  originalRowCount: number;
  cleanedRowCount: number;
  duplicatesDetected: number;
  duplicatesRemoved: number;
  trimmedCellCount: number;
  standardizedCategoryCount: number;
  imputedNumericCount: number;
  excludedNullGradeCount: number;
}

export interface DatasetState {
  fileName: string;
  fileType: 'csv' | 'xlsx';
  sheetName: string;
  availableSheets: string[];
  rawWorkbookSheets: Record<string, RawRow[]>;
  uploadedAt: string;
  rawRows: RawRow[];
  rawColumns: string[];
  cleanedRows: CleanRow[];
  profiles: ColumnProfile[];
  config: CleaningConfig;
  report: CleaningReport;
  hasDerivedAgeGroup: boolean;
  hasMultipleRecordsPerStudent: boolean;
  tierRuleDescription: string;
}

export interface FilterState {
  slicers: Record<string, string[]>;
  crossFilter: {
    column: string;
    value: string;
    label?: string;
  } | null;
}

export interface DrillThroughTarget {
  column: string;
  value: string;
}

export type DashboardPageId =
  | 'inspector'
  | 'overview'
  | 'performance'
  | 'factors'
  | 'groups'
  | 'insights'
  | 'ml_simulator'
  | 'ab_tester'
  | 'pivot_builder'
  | 'risk_triage'
  | 'explorer'
  | 'powerbi_spec';

export interface SavedBookmark {
  id: string;
  name: string;
  page: DashboardPageId;
  filters: FilterState;
  createdAt: string;
}

export interface VisualPreferences {
  showDataLabels: boolean;
  groupSort: 'avg_desc' | 'avg_asc' | 'count_desc';
}
