import type { DatasetState } from '../types/analytics';

function sanitizeTableName(fileName: string): string {
  const base = fileName.replace(/\.(csv|xlsx|xls|tsv)$/i, '').replace(/[^a-zA-Z0-9]+/g, '_');
  return base ? `Fact_${base}` : 'Fact_StudentPerformance';
}

function escapeDaxCol(col: string): string {
  return col.replace(/\]/g, ']]');
}

export function generatePowerQueryM(dataset: DatasetState): string {
  const tableName = sanitizeTableName(dataset.fileName);
  const activeProfiles = dataset.profiles.filter((p) => p.included);
  const removedCols = dataset.config.excludedColumns;

  const sourceBlock =
    dataset.fileType === 'csv'
      ? `    Source = Csv.Document(
        File.Contents("C:\\Data\\${dataset.fileName}"),
        [Delimiter=",", Columns=${dataset.rawColumns.length}, Encoding=65001, QuoteStyle=QuoteStyle.Csv]
    ),
    PromotedHeaders = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),`
      : `    Source = Excel.Workbook(
        File.Contents("C:\\Data\\${dataset.fileName}"),
        null,
        true
    ),
    SelectedSheet = Source{[Item="${dataset.sheetName}", Kind="Sheet"]}[Data],
    PromotedHeaders = Table.PromoteHeaders(SelectedSheet, [PromoteAllScalars=true]),`;

  const typeEntries = activeProfiles
    .map((p) => {
      const mType =
        p.kind === 'numeric'
          ? 'type number'
          : p.kind === 'date'
          ? 'type date'
          : 'type text';
      return `        {"${p.name}", ${mType}}`;
    })
    .join(',\n');

  const textCols = activeProfiles.filter((p) => p.kind === 'categorical' || p.kind === 'identifier');
  const trimStep =
    dataset.config.trimWhitespace && textCols.length > 0
      ? `    TrimmedText = Table.TransformColumns(
        TypedColumns,
        {
${textCols.map((c) => `            {"${c.name}", each if _ = null then null else Text.Trim(Text.Clean(Text.From(_))), type text}`).join(',\n')}
        }
    ),`
      : `    TrimmedText = TypedColumns,`;

  const caseStep =
    dataset.config.standardizeCase && textCols.length > 0
      ? `    StandardizedCase = Table.TransformColumns(
        TrimmedText,
        {
${textCols
  .filter((c) => c.kind === 'categorical')
  .map((c) => `            {"${c.name}", each if _ = null then null else Text.Proper(_), type text}`)
  .join(',\n')}
        }
    ),`
      : `    StandardizedCase = TrimmedText,`;

  const removeColsStep =
    removedCols.length > 0
      ? `    RemovedUnusedColumns = Table.RemoveColumns(StandardizedCase, {${removedCols.map((c) => `"${c}"`).join(', ')}}),`
      : `    RemovedUnusedColumns = StandardizedCase,`;

  const dedupeStep = dataset.config.removeDuplicates
    ? `    RemovedDuplicates = Table.Distinct(RemovedUnusedColumns),`
    : `    RemovedDuplicates = RemovedUnusedColumns,`;

  const gradeCol = dataset.config.primaryGradeColumn;
  const nullGradeStep =
    gradeCol && dataset.config.missingNumericStrategy === 'exclude'
      ? `    ValidatedGrades = Table.SelectRows(RemovedDuplicates, each Record.Field(_, "${gradeCol}") <> null),`
      : `    ValidatedGrades = RemovedDuplicates,`;

  const tierStep =
    gradeCol && dataset.config.performanceTierMode !== 'none'
      ? `    AddedPerformanceCategory = Table.AddColumn(
        ValidatedGrades,
        "Performance Category",
        each
            if Record.Field(_, "${gradeCol}") = null then null
            else if Record.Field(_, "${gradeCol}") >= ${dataset.config.highThreshold} then "High Performance"
            else if Record.Field(_, "${gradeCol}") < ${dataset.config.lowThreshold} then "Low Performance"
            else "Moderate Performance",
        type text
    )`
      : `    AddedPerformanceCategory = ValidatedGrades`;

  return `// Power Query M Script for Table: ${tableName}
// Keep original source file unchanged; update File.Contents path on your machine.
let
${sourceBlock}
    TypedColumns = Table.TransformColumnTypes(
        PromotedHeaders,
        {
${typeEntries}
        }
    ),
${trimStep}
${caseStep}
${removeColsStep}
${dedupeStep}
${nullGradeStep}
${tierStep}
in
    AddedPerformanceCategory`;
}

export interface DaxMeasureSpec {
  name: string;
  folder: string;
  format: string;
  description: string;
  formula: string;
}

export function generateDaxMeasures(dataset: DatasetState): DaxMeasureSpec[] {
  const tbl = sanitizeTableName(dataset.fileName);
  const gradeCol = dataset.config.primaryGradeColumn
    ? escapeDaxCol(dataset.config.primaryGradeColumn)
    : 'AcademicGrade';
  const idCol = dataset.config.studentIdColumn
    ? escapeDaxCol(dataset.config.studentIdColumn)
    : null;
  const highT = dataset.config.highThreshold;
  const lowT = dataset.config.lowThreshold;

  const firstCat = dataset.profiles.find(
    (p) => p.included && p.kind === 'categorical' && p.semanticRole !== 'pii'
  );
  const dynamicCol = firstCat ? escapeDaxCol(firstCat.name) : gradeCol;

  const measures: DaxMeasureSpec[] = [];

  if (idCol) {
    measures.push({
      name: 'Total Students',
      folder: '01. Volume',
      format: '#,##0',
      description: `Counts distinct student identifiers using '${idCol}'.`,
      formula: `Total Students =\nDISTINCTCOUNT ( '${tbl}'[${idCol}] )`,
    });
  }

  measures.push({
    name: 'Total Records',
    folder: '01. Volume',
    format: '#,##0',
    description: 'Total filtered academic records in the model.',
    formula: `Total Records =\nCOUNTROWS ( '${tbl}' )`,
  });

  measures.push(
    {
      name: 'Average Academic Grade',
      folder: '02. Grade Metrics',
      format: '0.00',
      description: `Mean of valid '${dataset.config.primaryGradeColumn}' values under active filters.`,
      formula: `Average Academic Grade =\nAVERAGE ( '${tbl}'[${gradeCol}] )`,
    },
    {
      name: 'Maximum Grade',
      folder: '02. Grade Metrics',
      format: '0.00',
      description: 'Highest valid academic grade in the active filter context.',
      formula: `Maximum Grade =\nMAX ( '${tbl}'[${gradeCol}] )`,
    },
    {
      name: 'Minimum Grade',
      folder: '02. Grade Metrics',
      format: '0.00',
      description: 'Lowest valid academic grade in the active filter context.',
      formula: `Minimum Grade =\nMIN ( '${tbl}'[${gradeCol}] )`,
    },
    {
      name: 'Median Grade',
      folder: '02. Grade Metrics',
      format: '0.00',
      description: '50th percentile academic grade (resistant to extreme outliers).',
      formula: `Median Grade =\nMEDIAN ( '${tbl}'[${gradeCol}] )`,
    },
    {
      name: 'Grade Standard Deviation',
      folder: '02. Grade Metrics',
      format: '0.00',
      description: 'Sample standard deviation measuring grade dispersion.',
      formula: `Grade Standard Deviation =\nSTDEV.S ( '${tbl}'[${gradeCol}] )`,
    }
  );

  if (dataset.config.performanceTierMode !== 'none') {
    const countExpr = idCol
      ? `DISTINCTCOUNT ( '${tbl}'[${idCol}] )`
      : `COUNTROWS ( '${tbl}' )`;

    measures.push(
      {
        name: 'High Performance Count',
        folder: '03. Performance Tiers',
        format: '#,##0',
        description: `Count of ${idCol ? 'students' : 'records'} with ${dataset.config.primaryGradeColumn} >= ${highT}.`,
        formula: `High Performance Count =\nCALCULATE (\n    ${countExpr},\n    '${tbl}'[${gradeCol}] >= ${highT}\n)`,
      },
      {
        name: 'Moderate Performance Count',
        folder: '03. Performance Tiers',
        format: '#,##0',
        description: `Count of ${idCol ? 'students' : 'records'} with ${lowT} <= grade < ${highT}.`,
        formula: `Moderate Performance Count =\nCALCULATE (\n    ${countExpr},\n    '${tbl}'[${gradeCol}] >= ${lowT},\n    '${tbl}'[${gradeCol}] < ${highT}\n)`,
      },
      {
        name: 'Low Performance Count',
        folder: '03. Performance Tiers',
        format: '#,##0',
        description: `Count of ${idCol ? 'students' : 'records'} below the academic support threshold (< ${lowT}).`,
        formula: `Low Performance Count =\nCALCULATE (\n    ${countExpr},\n    '${tbl}'[${gradeCol}] < ${lowT}\n)`,
      },
      {
        name: 'High Performance %',
        folder: '03. Performance Tiers',
        format: '0.0%',
        description: 'Share of valid records in the High Performance category.',
        formula: `High Performance % =\nVAR HighCnt = [High Performance Count]\nVAR TotalCnt = ${idCol ? '[Total Students]' : '[Total Records]'}\nRETURN\n    DIVIDE ( HighCnt, TotalCnt, 0 )`,
      },
      {
        name: 'Low Performance %',
        folder: '03. Performance Tiers',
        format: '0.0%',
        description: 'Share of valid records requiring academic support.',
        formula: `Low Performance % =\nVAR LowCnt = [Low Performance Count]\nVAR TotalCnt = ${idCol ? '[Total Students]' : '[Total Records]'}\nRETURN\n    DIVIDE ( LowCnt, TotalCnt, 0 )`,
      }
    );
  }

  measures.push(
    {
      name: 'Overall Benchmark Average',
      folder: '04. Comparisons & UI',
      format: '0.00',
      description: 'Overall average across all selected slicers, ignoring visual group breakdown.',
      formula: `Overall Benchmark Average =\nCALCULATE (\n    [Average Academic Grade],\n    ALLSELECTED ( '${tbl}' )\n)`,
    },
    {
      name: 'Variance vs Overall Average',
      folder: '04. Comparisons & UI',
      format: '+0.00;-0.00;0.00',
      description: 'Difference between the current group average and overall selected average.',
      formula: `Variance vs Overall Average =\nVAR GroupAvg = [Average Academic Grade]\nVAR OverallAvg = [Overall Benchmark Average]\nRETURN\n    IF ( NOT ISBLANK ( GroupAvg ), GroupAvg - OverallAvg )`,
    },
    {
      name: 'Dynamic Page Title',
      folder: '04. Comparisons & UI',
      format: 'Text',
      description: 'Responds dynamically to active slicer filters in page headers.',
      formula: `Dynamic Page Title =\nVAR SelectedGroup =\n    IF (\n        ISFILTERED ( '${tbl}'[${dynamicCol}] ),\n        SELECTEDVALUE ( '${tbl}'[${dynamicCol}], "Multiple Selected" ),\n        "All Records"\n    )\nRETURN\n    "Academic Performance Overview — " & SelectedGroup`,
    },
    {
      name: 'Performance Status Color',
      folder: '04. Comparisons & UI',
      format: 'Text (Conditional Formatting)',
      description: 'Returns corporate theme HEX code for Power BI Field Value conditional formatting.',
      formula: `Performance Status Color =\nVAR AvgVal = [Average Academic Grade]\nRETURN\n    SWITCH (\n        TRUE (),\n        ISBLANK ( AvgVal ), "#64748B",\n        AvgVal >= ${highT}, "#0F766E",\n        AvgVal < ${lowT}, "#DC2626",\n        "#F59E0B"\n    )`,
    }
  );

  return measures;
}

export function generatePowerBiThemeJson(): string {
  const theme = {
    name: 'Student Academic Performance Corporate Theme',
    dataColors: [
      '#142B4A',
      '#2563EB',
      '#0F766E',
      '#60A5FA',
      '#F59E0B',
      '#DC2626',
      '#64748B',
      '#DBEAFE',
    ],
    background: '#FFFFFF',
    foreground: '#1F2937',
    tableAccent: '#2563EB',
    good: '#0F766E',
    neutral: '#F59E0B',
    bad: '#DC2626',
    maximum: '#142B4A',
    center: '#DBEAFE',
    minimum: '#DC2626',
    null: '#CBD5E1',
    textClasses: {
      callout: {
        fontSize: 28,
        fontFace: 'Segoe UI Semibold',
        color: '#142B4A',
      },
      title: {
        fontSize: 13,
        fontFace: 'Segoe UI Semibold',
        color: '#1F2937',
      },
      header: {
        fontSize: 11,
        fontFace: 'Segoe UI Semibold',
        color: '#1F2937',
      },
      label: {
        fontSize: 10,
        fontFace: 'Segoe UI',
        color: '#64748B',
      },
    },
    visualStyles: {
      page: {
        '*': {
          background: [
            {
              color: { solid: { color: '#F5F7FB' } },
              transparency: 0,
            },
          ],
          outspace: [
            {
              color: { solid: { color: '#E2E8F0' } },
            },
          ],
        },
      },
      '*': {
        '*': {
          background: [
            {
              color: { solid: { color: '#FFFFFF' } },
              transparency: 0,
            },
          ],
          border: [
            {
              show: true,
              color: { solid: { color: '#E2E8F0' } },
              radius: 8,
            },
          ],
          visualHeader: [
            {
              background: { solid: { color: '#FFFFFF' } },
              border: { solid: { color: '#E2E8F0' } },
              foreground: { solid: { color: '#64748B' } },
            },
          ],
        },
      },
    },
  };
  return JSON.stringify(theme, null, 2);
}
