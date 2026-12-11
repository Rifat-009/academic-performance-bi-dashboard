import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  FileSpreadsheet,
  Globe,
  Link2,
  ShieldCheck,
  Upload,
} from 'lucide-react';

interface DatasetUploadViewProps {
  onFileSelected: (file: File) => Promise<void>;
  onUrlSubmitted: (url: string) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export const DatasetUploadView: React.FC<DatasetUploadViewProps> = ({
  onFileSelected,
  onUrlSubmitted,
  loading,
  error,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [remoteUrl, setRemoteUrl] = useState('');

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await onFileSelected(files[0]);
  };

  const handleUrlLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remoteUrl.trim() || loading) return;
    await onUrlSubmitted(remoteUrl.trim());
  };

  return (
    <div className="max-w-5xl mx-auto py-8 px-2">
      <div className="mb-8">
        <p className="text-xs font-medium text-[#2563EB] tracking-normal mb-2">
          Step 1 · Dataset Ingestion &amp; Schema Inspection
        </p>
        <h1 className="text-2xl md:text-3xl font-bold text-[#142B4A] tracking-tight">
          Student Academic Performance Analysis
        </h1>
        <p className="mt-2 text-sm text-[#64748B] max-w-2xl leading-relaxed">
          Upload your actual CSV or Excel workbook—or connect any public GitHub CSV or Google Sheet
          URL for free—to inspect every column, apply non-destructive Power Query cleaning, explore
          all five interactive BI pages, and export Power BI Desktop artifacts.
        </p>
      </div>

      {/* Primary Upload Dropzone + Free Public URL Loader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`lg:col-span-7 bg-white rounded-lg border-2 border-dashed p-8 text-center flex flex-col justify-center transition-colors duration-150 ${
            dragging
              ? 'border-[#2563EB] bg-[#EFF6FF]/60'
              : 'border-slate-300 hover:border-[#2563EB]/70'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.tsv"
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />

          <div className="mx-auto w-11 h-11 rounded-lg bg-[#DBEAFE] text-[#142B4A] flex items-center justify-center mb-3.5">
            <FileSpreadsheet className="w-5 h-5" />
          </div>

          <h2 className="text-base font-semibold text-[#142B4A]">
            {loading
              ? 'Inspecting dataset schema and records...'
              : 'Drop your CSV or Excel dataset here'}
          </h2>
          <p className="mt-1.5 text-xs text-[#64748B] max-w-md mx-auto">
            Supports .csv, .xlsx, and .xls workbooks. Saved locally in your browser via IndexedDB so
            your session persists across reloads with zero server costs.
          </p>

          <div className="mt-5 flex items-center justify-center">
            <button
              type="button"
              disabled={loading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#142B4A] text-white text-xs font-medium hover:bg-[#1E3A61] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              {loading ? 'Reading Workbook...' : 'Select Local File'}
            </button>
          </div>
        </div>

        {/* Free Public URL Importer (GitHub Raw / Google Sheets CSV) */}
        <div className="lg:col-span-5 bg-white rounded-lg border border-slate-200/90 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#142B4A] mb-2">
              <Globe className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-sm font-semibold">Connect Public Dataset URL (Free)</h2>
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Paste a public GitHub file URL (automatically converted to raw CSV), a publicly shared
              Google Sheets link, or any CORS-enabled CSV/Excel URL. No API keys required.
            </p>

            <form onSubmit={handleUrlLoad} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="public-dataset-url"
                  className="block text-[11px] font-medium text-[#1F2937] mb-1"
                >
                  Dataset URL
                </label>
                <div className="flex items-center gap-2 h-9 px-3 rounded-md border border-slate-200 bg-[#F8FAFC] focus-within:border-[#2563EB] focus-within:bg-white">
                  <Link2 className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  <input
                    id="public-dataset-url"
                    type="url"
                    value={remoteUrl}
                    onChange={(e) => setRemoteUrl(e.target.value)}
                    placeholder="https://raw.githubusercontent.com/.../students.csv"
                    className="w-full text-xs bg-transparent outline-none text-[#1F2937] placeholder:text-[#94A3B8]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !remoteUrl.trim()}
                className="w-full h-9 px-4 rounded-md bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {loading ? 'Fetching Remote Dataset...' : 'Fetch & Inspect URL'}
              </button>
            </form>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-[#64748B]">
            Supports GitHub <span className="font-mono">blob/</span> &amp;{' '}
            <span className="font-mono">raw</span> links, plus Google Sheets set to &ldquo;Anyone
            with the link.&rdquo;
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2.5 text-left bg-red-50 border border-red-200 rounded-md px-4 py-3 text-xs text-[#DC2626]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Architecture Highlights */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-[#142B4A]">01. Strict Schema Grounding</h3>
          <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
            No columns are ever invented and no fictional students are generated. Charts, slicers,
            and DAX formulas bind strictly to the real variables found in your file.
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-[#142B4A]">02. Five Interactive BI Pages</h3>
          <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
            Executive Overview, Academic Performance (with Box Plot), Performance Factors
            (Correlation Matrix &amp; Trendlines), Student Group Analysis with Drill-Through, and
            Dynamic Key Insights with What-If Simulation.
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-[#142B4A]">03. Free Exports &amp; GitHub Ready</h3>
          <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
            Export high-DPI PNG page screenshots, cleaned Excel/CSV files, custom bookmarks, Power
            Query M scripts, `_Measures` DAX, and corporate Power BI Theme JSON.
          </p>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-2 text-xs text-[#64748B]">
        <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
        <span>
          100% browser-side processing with zero paid keys. Original data stays unmodified and
          personally identifiable columns are automatically masked in drill-through tables.
        </span>
      </div>
    </div>
  );
};
