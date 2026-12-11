import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Info } from 'lucide-react';
import type { DatasetState } from '../types/analytics';
import {
  generateDaxMeasures,
  generatePowerBiThemeJson,
  generatePowerQueryM,
} from '../utils/powerBiGenerator';
import { getCategorizableColumns } from '../utils/stats';

interface PowerBiSpecPageProps {
  dataset: DatasetState;
}

type SpecTab = 'dax' | 'powerquery' | 'theme' | 'blueprint';

function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const PowerBiSpecPage: React.FC<PowerBiSpecPageProps> = ({ dataset }) => {
  const [tab, setTab] = useState<SpecTab>('dax');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const daxMeasures = useMemo(() => generateDaxMeasures(dataset), [dataset]);
  const powerQueryScript = useMemo(() => generatePowerQueryM(dataset), [dataset]);
  const themeJson = useMemo(() => generatePowerBiThemeJson(), []);

  const slicerCols = useMemo(
    () => getCategorizableColumns(dataset.profiles, dataset.hasDerivedAgeGroup),
    [dataset.profiles, dataset.hasDerivedAgeGroup]
  );

  const numericPredictors = useMemo(
    () =>
      dataset.profiles
        .filter(
          (p) =>
            p.included &&
            p.kind === 'numeric' &&
            p.name !== dataset.config.primaryGradeColumn &&
            p.semanticRole !== 'student_id'
        )
        .map((p) => p.name),
    [dataset.profiles, dataset.config.primaryGradeColumn]
  );

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback omitted if blocked
    }
  };

  const allDaxFileContent = useMemo(() => {
    return (
      `// Dedicated Measure Table: _Measures\n` +
      `// Create via Home -> Enter Data -> Name table "_Measures" -> Load\n` +
      `// Source Dataset: ${dataset.fileName}\n\n` +
      daxMeasures
        .map((m) => `// [${m.folder}] Format: ${m.format}\n// ${m.description}\n${m.formula}\n`)
        .join('\n')
    );
  }, [daxMeasures, dataset.fileName]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#142B4A]">
            POWER BI DESKTOP (.PBIX) IMPLEMENTATION SPECIFICATION
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Dataset-specific Power Query M script, `_Measures` DAX table, corporate Theme JSON, and
            5-page interaction configuration for {dataset.fileName}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            triggerTextDownload(
              'StudentPerformance_PowerBI_Theme.json',
              themeJson,
              'application/json'
            )
          }
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-[#142B4A] text-white text-xs font-medium hover:bg-[#1E3A61] cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Download Power BI Theme (.json)
        </button>
      </div>

      {/* Transparent Environment Disclosure */}
      <div className="bg-white border border-slate-200/90 rounded-lg px-4 py-3 flex items-start gap-3 text-xs text-[#1F2937]">
        <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-[#142B4A]">PBIX Authoring Notice:</strong> Direct
          binary <code className="font-mono text-[#142B4A]">.pbix</code> compilation requires
          Microsoft Power BI Desktop on Windows. Every artifact below is dynamically generated from
          your actual uploaded schema so you can import the theme, paste the Power Query M script
          and <code className="font-mono text-[#142B4A]">_Measures</code> DAX formulas, and save
          your finished <code className="font-mono text-[#142B4A]">.pbix</code> file in minutes.
        </p>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-lg w-fit">
        {(
          [
            { id: 'dax', label: `_Measures DAX (${daxMeasures.length})` },
            { id: 'powerquery', label: 'Power Query (M)' },
            { id: 'theme', label: 'Corporate Theme JSON' },
            { id: 'blueprint', label: '5-Page Field & Interaction Spec' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === t.id
                ? 'bg-[#142B4A] text-white'
                : 'text-[#64748B] hover:text-[#142B4A] hover:bg-[#F5F7FB]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DAX MEASURES */}
      {tab === 'dax' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-lg px-5 py-3.5">
            <div className="text-xs text-[#64748B]">
              In Power BI Desktop: <strong className="text-[#142B4A]">Home → Enter Data</strong>,
              name the empty table <code className="font-mono text-[#142B4A]">_Measures</code>, then
              create each measure inside it and hide Column1.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy('all_dax', allDaxFileContent)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-slate-200 bg-white text-xs font-medium text-[#1F2937] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'all_dax' ? (
                  <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                )}
                {copiedKey === 'all_dax' ? 'Copied All' : 'Copy All DAX'}
              </button>
              <button
                type="button"
                onClick={() => triggerTextDownload('_Measures.dax', allDaxFileContent)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download .dax
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {daxMeasures.map((m) => (
              <div
                key={m.name}
                className="bg-white border border-slate-200/90 rounded-lg p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-[#64748B]">
                        {m.folder} · Format: <span className="font-mono">{m.format}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#142B4A] mt-0.5">{m.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(m.name, m.formula)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-slate-200 text-[11px] font-medium text-[#1F2937] hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      {copiedKey === m.name ? (
                        <Check className="w-3 h-3 text-[#0F766E]" />
                      ) : (
                        <Copy className="w-3 h-3 text-[#64748B]" />
                      )}
                      {copiedKey === m.name ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">{m.description}</p>
                </div>

                <pre className="mt-3 p-3 rounded-md bg-[#F8FAFC] border border-slate-200/80 text-[11px] font-mono text-[#142B4A] overflow-x-auto leading-relaxed">
                  {m.formula}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: POWER QUERY M */}
      {tab === 'powerquery' && (
        <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Power Query M Transformation Script
              </h2>
              <p className="text-xs text-[#64748B]">
                In Power BI Desktop: Transform Data → New Source → Blank Query → Advanced Editor →
                Paste script below.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('pq', powerQueryScript)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-slate-200 text-xs font-medium text-[#1F2937] hover:bg-slate-50 cursor-pointer"
              >
                {copiedKey === 'pq' ? (
                  <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                )}
                {copiedKey === 'pq' ? 'Copied' : 'Copy M Script'}
              </button>
              <button
                type="button"
                onClick={() => triggerTextDownload('PowerQuery_Transformations.pq', powerQueryScript)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download .pq
              </button>
            </div>
          </div>
          <pre className="p-5 text-xs font-mono text-[#142B4A] bg-[#F8FAFC] overflow-x-auto leading-relaxed">
            {powerQueryScript}
          </pre>
        </div>
      )}

      {/* TAB 3: THEME JSON */}
      {tab === 'theme' && (
        <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#142B4A]">
                Corporate Power BI Theme JSON
              </h2>
              <p className="text-xs text-[#64748B]">
                Apply in Power BI Desktop via View → Themes → Browse for themes → select downloaded
                JSON file.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('theme', themeJson)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-slate-200 text-xs font-medium text-[#1F2937] hover:bg-slate-50 cursor-pointer"
              >
                {copiedKey === 'theme' ? (
                  <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                )}
                {copiedKey === 'theme' ? 'Copied' : 'Copy JSON'}
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerTextDownload(
                    'StudentPerformance_PowerBI_Theme.json',
                    themeJson,
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download .json
              </button>
            </div>
          </div>
          <pre className="p-5 text-xs font-mono text-[#142B4A] bg-[#F8FAFC] overflow-x-auto leading-relaxed max-h-[520px]">
            {themeJson}
          </pre>
        </div>
      )}

      {/* TAB 4: 5-PAGE BLUEPRINT */}
      {tab === 'blueprint' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[
            {
              page: 'Page 1 · Executive Overview (16:9)',
              items: [
                `KPI Cards: ${dataset.config.studentIdColumn ? '[Total Students]' : '[Total Records]'}, [Average Academic Grade], [Maximum Grade], [Minimum Grade], [High Performance Count], [Low Performance Count].`,
                `Histogram (Clustered Column): Bin '${dataset.config.primaryGradeColumn}' (New Group → Bins) on X-axis, ${dataset.config.studentIdColumn ? '[Total Students]' : '[Total Records]'} on Y-axis.`,
                `Donut Chart: 'Performance Category' in Legend, [Total Records] in Values.`,
                `Horizontal Bar: '${slicerCols[0] ?? 'Available Category'}' on Y-axis, [Average Academic Grade] on X-axis with Average Constant Line.`,
                `Slicers (Dropdown style): ${slicerCols.slice(0, 5).join(', ') || 'None detected'}.`,
              ],
            },
            {
              page: 'Page 2 · Academic Performance Analysis',
              items: [
                `Box & Whisker Chart (AppSource MAQ / Box and Whisker by MAQ Software): Category = '${slicerCols[0] ?? 'Group'}', Value = '${dataset.config.primaryGradeColumn}'.`,
                `100% Stacked Bar: Y-axis = '${slicerCols[0] ?? 'Group'}', Legend = 'Performance Category', X-axis = [Total Records].`,
                `Summary Table/Matrix: Rows = '${slicerCols[0] ?? 'Group'}', Values = [Total Records], [Average Academic Grade], [Median Grade], [Grade Standard Deviation], [Variance vs Overall Average] with Field Value conditional formatting using [Performance Status Color].`,
              ],
            },
            {
              page: 'Page 3 · Factors Associated with Performance',
              items: [
                numericPredictors.length > 0
                  ? `Scatter Charts (with Analytics Pane Trend Line enabled): Y-axis = '${dataset.config.primaryGradeColumn}', X-axis = ${numericPredictors.slice(0, 3).map((c) => `'${c}'`).join(', ')} (turn off summarization or place ID/Index in Values).`
                  : `Scatter charts omitted because no secondary numeric predictors exist alongside '${dataset.config.primaryGradeColumn}'.`,
                `Correlation Heatmap: Use Power BI Python/R visual or Matrix with precomputed correlation table across numeric fields (${[dataset.config.primaryGradeColumn, ...numericPredictors].slice(0, 6).join(', ')}).`,
                `Disclaimer subtitle: Note that correlations indicate observed association only, not causation.`,
              ],
            },
            {
              page: 'Page 4 & 5 · Groups, Insights & Interactions',
              items: [
                `Page 4 Demographic Charts: Use available columns (${slicerCols.slice(0, 4).join(', ') || 'None'}) with Donut + Clustered Column comparisons.`,
                `Page 5 Dynamic Insight Cards: Bind Callout Cards to [Average Academic Grade], [High Performance %], [Low Performance %], and top/bottom filtered group measures.`,
                `Edit Interactions (Format → Edit Interactions): Set all bar/donut visuals to Filter (not Highlight) adjacent charts.`,
                `Reset Filters Bookmark: Clear all slicers → View → Bookmarks → Add "Reset Filters" (check Data only, uncheck Current Page) → Bind to Reset Filters button.`,
                `Drill-Through & Report-Page Tooltip: Create hidden Tooltip page (320×240px) with [Average Academic Grade], [Total Records], [High Performance %], [Low Performance %]; create Drill-Through page keyed on '${slicerCols[0] ?? 'Group'}' excluding PII columns.`,
              ],
            },
          ].map((block) => (
            <div
              key={block.page}
              className="bg-white border border-slate-200/90 rounded-lg p-5"
            >
              <h3 className="text-sm font-semibold text-[#142B4A] mb-3">{block.page}</h3>
              <ul className="space-y-2 text-xs text-[#1F2937] leading-relaxed list-disc pl-4">
                {block.items.map((line, i) => (
                  <li key={i} className="text-[#475569]">
                    <span className="text-[#1F2937]">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
