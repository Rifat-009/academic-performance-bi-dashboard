import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Brain,
  Camera,
  Code2,
  Database,
  GitBranch,
  Grid3X3,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Scale,
  Table2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  CleaningConfig,
  DashboardPageId,
  DatasetState,
  DrillThroughTarget,
  FilterState,
  SavedBookmark,
} from './types/analytics';
import {
  buildDatasetState,
  parseDatasetFromUrl,
  parseUploadedFile,
} from './utils/datasetEngine';
import { applyAllFilters, getCategorizableColumns } from './utils/stats';
import {
  clearSavedSession,
  loadSavedBookmarks,
  loadSessionFromBrowser,
  persistBookmarks,
  saveSessionToBrowser,
} from './utils/storage';
import { captureElementAsPng } from './utils/exporters';
import { DatasetUploadView } from './components/DatasetUploadView';
import { DataInspectorPage } from './components/DataInspectorPage';
import { SlicerBar } from './components/SlicerBar';
import { Page1Overview } from './components/Page1Overview';
import { Page2Performance } from './components/Page2Performance';
import { Page3Factors } from './components/Page3Factors';
import { Page4Groups } from './components/Page4Groups';
import { Page5Insights } from './components/Page5Insights';
import { PageMlSimulator } from './components/PageMlSimulator';
import { PageAbTester } from './components/PageAbTester';
import { PagePivotBuilder } from './components/PagePivotBuilder';
import { PageRiskTriage } from './components/PageRiskTriage';
import { DataExplorerPage } from './components/DataExplorerPage';
import { DrillThroughModal } from './components/DrillThroughModal';
import { PowerBiSpecPage } from './components/PowerBiSpecPage';

const INITIAL_FILTERS: FilterState = {
  slicers: {},
  crossFilter: null,
};

interface NavItem {
  id: DashboardPageId;
  label: string;
  shortLabel: string;
  group: 'data' | 'pages' | 'advanced' | 'export';
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'inspector',
    label: 'Dataset & Power Query',
    shortLabel: 'Inspector',
    group: 'data',
    icon: Database,
  },
  {
    id: 'overview',
    label: '1. Executive Overview',
    shortLabel: 'Executive Overview',
    group: 'pages',
    icon: LayoutDashboard,
  },
  {
    id: 'performance',
    label: '2. Performance Analysis',
    shortLabel: 'Performance Analysis',
    group: 'pages',
    icon: BarChart3,
  },
  {
    id: 'factors',
    label: '3. Performance Factors',
    shortLabel: 'Performance Factors',
    group: 'pages',
    icon: GitBranch,
  },
  {
    id: 'groups',
    label: '4. Student Group Analysis',
    shortLabel: 'Student Groups',
    group: 'pages',
    icon: Users,
  },
  {
    id: 'insights',
    label: '5. Key Insights & Support',
    shortLabel: 'Key Insights',
    group: 'pages',
    icon: Lightbulb,
  },
  {
    id: 'ml_simulator',
    label: 'ML Grade Simulator',
    shortLabel: 'ML Simulator',
    group: 'advanced',
    icon: Brain,
  },
  {
    id: 'ab_tester',
    label: 'A/B Hypothesis Tester',
    shortLabel: 'A/B Tester',
    group: 'advanced',
    icon: Scale,
  },
  {
    id: 'pivot_builder',
    label: 'Pivot & Chart Builder',
    shortLabel: 'Pivot Builder',
    group: 'advanced',
    icon: Grid3X3,
  },
  {
    id: 'risk_triage',
    label: 'Outlier & Risk Triage',
    shortLabel: 'Risk Triage',
    group: 'advanced',
    icon: AlertTriangle,
  },
  {
    id: 'explorer',
    label: 'Record Explorer & Export',
    shortLabel: 'Record Explorer',
    group: 'export',
    icon: Table2,
  },
  {
    id: 'powerbi_spec',
    label: 'Power BI Spec (.pbix)',
    shortLabel: 'Power BI Spec',
    group: 'export',
    icon: Code2,
  },
];

export default function App() {
  const [dataset, setDataset] = useState<DatasetState | null>(null);
  const [activePage, setActivePage] = useState<DashboardPageId>('inspector');
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [drillTarget, setDrillTarget] = useState<DrillThroughTarget | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [capturingPng, setCapturingPng] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showDataLabels, setShowDataLabels] = useState(false);
  const [bookmarks, setBookmarks] = useState<SavedBookmark[]>(() => loadSavedBookmarks());

  const canvasRef = useRef<HTMLElement>(null);

  // Restore last uploaded dataset & Power Query config cleanly from local IndexedDB
  useEffect(() => {
    let active = true;
    loadSessionFromBrowser()
      .then((saved) => {
        if (!active || !saved) return;
        const rebuilt = buildDatasetState(
          saved.fileName,
          saved.fileType,
          saved.sheetName,
          saved.rawWorkbookSheets,
          saved.config
        );
        setDataset(rebuilt);
        setActivePage('overview');
      })
      .finally(() => {
        if (active) setRestoring(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistCurrentDataset = (ds: DatasetState) => {
    saveSessionToBrowser({
      fileName: ds.fileName,
      fileType: ds.fileType,
      sheetName: ds.sheetName,
      rawWorkbookSheets: ds.rawWorkbookSheets,
      config: ds.config,
      savedAt: new Date().toISOString(),
    });
  };

  const handleFileUpload = async (file: File) => {
    setLoading(true);
    setUploadError(null);
    try {
      const parsed = await parseUploadedFile(file);
      setDataset(parsed);
      persistCurrentDataset(parsed);
      setFilters(INITIAL_FILTERS);
      setDrillTarget(null);
      setActivePage('inspector');
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not read the uploaded file. Please verify it is a valid CSV or Excel workbook.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleUrlLoad = async (url: string) => {
    setLoading(true);
    setUploadError(null);
    try {
      const parsed = await parseDatasetFromUrl(url);
      setDataset(parsed);
      persistCurrentDataset(parsed);
      setFilters(INITIAL_FILTERS);
      setDrillTarget(null);
      setActivePage('inspector');
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Unable to load the remote dataset URL.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateConfig = (partial: Partial<CleaningConfig>) => {
    if (!dataset) return;
    const nextConfig: CleaningConfig = { ...dataset.config, ...partial };
    const rebuilt = buildDatasetState(
      dataset.fileName,
      dataset.fileType,
      dataset.sheetName,
      dataset.rawWorkbookSheets,
      nextConfig
    );
    setDataset(rebuilt);
    persistCurrentDataset(rebuilt);
    setFilters(INITIAL_FILTERS);
    setDrillTarget(null);
  };

  const handleSwitchSheet = (sheetName: string) => {
    if (!dataset) return;
    const rebuilt = buildDatasetState(
      dataset.fileName,
      dataset.fileType,
      sheetName,
      dataset.rawWorkbookSheets
    );
    setDataset(rebuilt);
    persistCurrentDataset(rebuilt);
    setFilters(INITIAL_FILTERS);
    setDrillTarget(null);
  };

  const handleClearSession = async () => {
    await clearSavedSession();
    setDataset(null);
    setFilters(INITIAL_FILTERS);
    setDrillTarget(null);
    setActivePage('inspector');
  };

  const filteredRows = useMemo(() => {
    if (!dataset) return [];
    return applyAllFilters(dataset.cleanedRows, filters, dataset.config);
  }, [dataset, filters]);

  const slicerColumns = useMemo(() => {
    if (!dataset) return [];
    const cols = getCategorizableColumns(dataset.profiles, dataset.hasDerivedAgeGroup);
    const priorityRoles = new Set(['gender', 'age', 'school', 'subject', 'period', 'parent_edu']);
    const prioritized = dataset.profiles
      .filter((p) => cols.includes(p.name) && priorityRoles.has(p.semanticRole))
      .map((p) => p.name);
    const rest = cols.filter((c) => !prioritized.includes(c));
    return [...prioritized, ...rest];
  }, [dataset]);

  const handleUpdateSlicer = (column: string, values: string[]) => {
    setFilters((prev) => ({
      ...prev,
      slicers: {
        ...prev.slicers,
        [column]: values,
      },
    }));
  };

  const handleToggleCrossFilter = (column: string, value: string) => {
    setFilters((prev) => {
      if (prev.crossFilter?.column === column && prev.crossFilter.value === value) {
        return { ...prev, crossFilter: null };
      }
      return { ...prev, crossFilter: { column, value } };
    });
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
  };

  const handleSaveBookmark = (name: string) => {
    const newBm: SavedBookmark = {
      id: `${Date.now()}`,
      name,
      page: activePage,
      filters: {
        slicers: { ...filters.slicers },
        crossFilter: filters.crossFilter ? { ...filters.crossFilter } : null,
      },
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const next = [newBm, ...bookmarks].slice(0, 12);
    setBookmarks(next);
    persistBookmarks(next);
  };

  const handleApplyBookmark = (bm: SavedBookmark) => {
    setActivePage(bm.page);
    setFilters(bm.filters);
    setDrillTarget(null);
  };

  const handleDeleteBookmark = (id: string) => {
    const next = bookmarks.filter((b) => b.id !== id);
    setBookmarks(next);
    persistBookmarks(next);
  };

  const handleCaptureScreenshot = async () => {
    if (!canvasRef.current || capturingPng) return;
    setCapturingPng(true);
    try {
      const label = drillTarget
        ? `DrillThrough_${drillTarget.value}`
        : currentNavMeta.shortLabel;
      await captureElementAsPng(canvasRef.current, label);
    } catch {
      window.print();
    } finally {
      setCapturingPng(false);
    }
  };

  const isAnalyticalPage =
    activePage === 'overview' ||
    activePage === 'performance' ||
    activePage === 'factors' ||
    activePage === 'groups' ||
    activePage === 'insights' ||
    activePage === 'ml_simulator' ||
    activePage === 'ab_tester' ||
    activePage === 'pivot_builder' ||
    activePage === 'risk_triage' ||
    activePage === 'explorer';

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  const handleSelectNav = (id: DashboardPageId) => {
    if (!dataset && id !== 'inspector') return;
    setActivePage(id);
    setDrillTarget(null);
    setMobileNavOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#142B4A] text-slate-100">
      {/* Brand Lockup */}
      <div className="px-5 h-14 flex items-center justify-between border-b border-white/10 shrink-0">
        <span className="font-display font-bold text-sm tracking-tight text-white whitespace-nowrap">
          Academic BI
        </span>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1 text-slate-300 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <div className="px-2.5 mb-2 text-[11px] font-medium text-slate-400">
            Data Source
          </div>
          {NAV_ITEMS.filter((i) => i.group === 'data').map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id && !drillTarget;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 h-9 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div>
          <div className="px-2.5 mb-2 text-[11px] font-medium text-slate-400">
            Report Pages
          </div>
          <div className="space-y-1">
            {NAV_ITEMS.filter((i) => i.group === 'pages').map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id && !drillTarget;
              const disabled = !dataset;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectNav(item.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 h-9 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    disabled
                      ? 'text-slate-500 cursor-not-allowed'
                      : active
                      ? 'bg-[#2563EB] text-white cursor-pointer'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="px-2.5 mb-2 text-[11px] font-medium text-slate-400">
            Advanced Analytics
          </div>
          <div className="space-y-1">
            {NAV_ITEMS.filter((i) => i.group === 'advanced').map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id && !drillTarget;
              const disabled = !dataset;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectNav(item.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 h-9 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    disabled
                      ? 'text-slate-500 cursor-not-allowed'
                      : active
                      ? 'bg-[#2563EB] text-white cursor-pointer'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="px-2.5 mb-2 text-[11px] font-medium text-slate-400">
            Export &amp; Power BI
          </div>
          <div className="space-y-1">
            {NAV_ITEMS.filter((i) => i.group === 'export').map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id && !drillTarget;
              const disabled = !dataset;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectNav(item.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 h-9 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    disabled
                      ? 'text-slate-500 cursor-not-allowed'
                      : active
                      ? 'bg-[#2563EB] text-white cursor-pointer'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Active Dataset Summary Footer in Sidebar */}
      <div className="px-4 py-3.5 border-t border-white/10 text-[11px] text-slate-300">
        {dataset ? (
          <div className="space-y-1">
            <div className="font-medium text-white truncate" title={dataset.fileName}>
              {dataset.fileName}
            </div>
            <div className="text-slate-400 font-mono tabular-nums">
              {dataset.report.cleanedRowCount.toLocaleString()} rows ·{' '}
              {dataset.profiles.filter((p) => p.included).length} cols
            </div>
          </div>
        ) : (
          <div className="text-slate-400">No dataset loaded yet</div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F7FB] text-[#1F2937]">
      {/* Desktop Left Navigation Sidebar (252px) */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[260px] h-full shadow-xl">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close overlay"
            onClick={() => setMobileNavOpen(false)}
            className="flex-1 bg-slate-900/40"
          />
        </div>
      )}

      {/* Main 16:9 Workspace Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left — 1 Primary Action on Right */}
        <header className="h-14 bg-white border-b border-slate-200/90 px-5 flex items-center justify-between gap-6 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-md text-[#142B4A] hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#64748B] truncate">
              <span className="font-medium text-[#142B4A] whitespace-nowrap">
                Student Academic Performance
              </span>
              <span aria-hidden="true">/</span>
              <span className="truncate">
                {drillTarget
                  ? `Drill-Through: ${drillTarget.value}`
                  : currentNavMeta.shortLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {dataset ? (
              <button
                type="button"
                disabled={capturingPng}
                onClick={handleCaptureScreenshot}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-[#142B4A] text-white text-xs font-medium hover:bg-[#1E3A61] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                {capturingPng ? 'Saving PNG...' : 'Save PNG Screenshot'}
              </button>
            ) : (
              <label className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" />
                Upload Dataset
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,.tsv"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                  }}
                />
              </label>
            )}
          </div>
        </header>

        {/* Main Viewport Canvas */}
        <main
          ref={canvasRef}
          className="flex-1 w-full max-w-[1440px] mx-auto px-5 py-5 space-y-5"
        >
          {restoring ? (
            <div className="py-20 text-center text-xs text-[#64748B]">
              Checking saved browser session...
            </div>
          ) : !dataset ? (
            <DatasetUploadView
              onFileSelected={handleFileUpload}
              onUrlSubmitted={handleUrlLoad}
              loading={loading}
              error={uploadError}
            />
          ) : (
            <>
              {/* Shared Dynamic Slicer Bar across all Analytical Pages */}
              {isAnalyticalPage && !drillTarget && (
                <SlicerBar
                  rows={dataset.cleanedRows}
                  slicerColumns={slicerColumns}
                  filters={filters}
                  onUpdateSlicer={handleUpdateSlicer}
                  onClearCrossFilter={() =>
                    setFilters((prev) => ({ ...prev, crossFilter: null }))
                  }
                  onResetAll={handleResetFilters}
                  filteredCount={filteredRows.length}
                  totalCount={dataset.cleanedRows.length}
                  bookmarks={bookmarks}
                  onSaveBookmark={handleSaveBookmark}
                  onApplyBookmark={handleApplyBookmark}
                  onDeleteBookmark={handleDeleteBookmark}
                  showDataLabels={showDataLabels}
                  onToggleDataLabels={() => setShowDataLabels((v) => !v)}
                />
              )}

              {/* Active Page View or Drill-Through View */}
              {drillTarget ? (
                <DrillThroughModal
                  dataset={dataset}
                  filteredRows={filteredRows}
                  target={drillTarget}
                  onClose={() => setDrillTarget(null)}
                />
              ) : activePage === 'inspector' ? (
                <DataInspectorPage
                  dataset={dataset}
                  onUpdateConfig={handleUpdateConfig}
                  onSwitchSheet={handleSwitchSheet}
                  onUploadNewFile={handleFileUpload}
                  onClearSession={handleClearSession}
                  onProceedToDashboard={() => setActivePage('overview')}
                />
              ) : activePage === 'overview' ? (
                <Page1Overview
                  dataset={dataset}
                  filteredRows={filteredRows}
                  filters={filters}
                  showDataLabels={showDataLabels}
                  onToggleCrossFilter={handleToggleCrossFilter}
                />
              ) : activePage === 'performance' ? (
                <Page2Performance
                  dataset={dataset}
                  filteredRows={filteredRows}
                  filters={filters}
                  onToggleCrossFilter={handleToggleCrossFilter}
                  onDrillThrough={(column, value) => setDrillTarget({ column, value })}
                />
              ) : activePage === 'factors' ? (
                <Page3Factors
                  dataset={dataset}
                  filteredRows={filteredRows}
                  filters={filters}
                  onToggleCrossFilter={handleToggleCrossFilter}
                />
              ) : activePage === 'groups' ? (
                <Page4Groups
                  dataset={dataset}
                  filteredRows={filteredRows}
                  filters={filters}
                  onToggleCrossFilter={handleToggleCrossFilter}
                  onDrillThrough={(column, value) => setDrillTarget({ column, value })}
                />
              ) : activePage === 'insights' ? (
                <Page5Insights
                  dataset={dataset}
                  filteredRows={filteredRows}
                  filters={filters}
                  onDrillThrough={(column, value) => setDrillTarget({ column, value })}
                  onApplyThresholds={(highThreshold, lowThreshold) =>
                    handleUpdateConfig({
                      performanceTierMode: 'custom',
                      highThreshold,
                      lowThreshold,
                    })
                  }
                />
              ) : activePage === 'ml_simulator' ? (
                <PageMlSimulator
                  dataset={dataset}
                  filteredRows={filteredRows}
                  filters={filters}
                />
              ) : activePage === 'ab_tester' ? (
                <PageAbTester
                  dataset={dataset}
                  filteredRows={filteredRows}
                  filters={filters}
                />
              ) : activePage === 'pivot_builder' ? (
                <PagePivotBuilder
                  dataset={dataset}
                  filteredRows={filteredRows}
                  filters={filters}
                />
              ) : activePage === 'risk_triage' ? (
                <PageRiskTriage
                  dataset={dataset}
                  filteredRows={filteredRows}
                  filters={filters}
                />
              ) : activePage === 'explorer' ? (
                <DataExplorerPage dataset={dataset} filteredRows={filteredRows} />
              ) : (
                <PowerBiSpecPage dataset={dataset} />
              )}
            </>
          )}
        </main>

        {/* Quiet Corporate Footer */}
        <footer className="px-5 py-3 border-t border-slate-200/80 bg-white text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2 no-print">
          <span>Student Academic Performance Analysis · Interactive BI Portfolio Dashboard</span>
          <span>
            {dataset
              ? `Active Measure: ${dataset.config.primaryGradeColumn || 'None'} · Session Saved Locally`
              : 'Upload a local file or public CSV URL to begin analysis'}
          </span>
        </footer>
      </div>
    </div>
  );
}
