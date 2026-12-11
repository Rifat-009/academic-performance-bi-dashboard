import React from 'react';
import { formatNum, formatPct } from '../utils/stats';

export interface TooltipMetricRow {
  label: string;
  value: string;
  emphasis?: 'navy' | 'teal' | 'warning' | 'danger' | 'muted';
}

interface ReportPageTooltipProps {
  title: string;
  subtitle?: string;
  rows: TooltipMetricRow[];
  footerNote?: string;
}

const EMPHASIS_CLASS: Record<NonNullable<TooltipMetricRow['emphasis']>, string> = {
  navy: 'text-[#142B4A] font-semibold',
  teal: 'text-[#0F766E] font-semibold',
  warning: 'text-[#B45309] font-semibold',
  danger: 'text-[#DC2626] font-semibold',
  muted: 'text-[#64748B]',
};

export const ReportPageTooltip: React.FC<ReportPageTooltipProps> = ({
  title,
  subtitle,
  rows,
  footerNote,
}) => {
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-md px-3.5 py-3 min-w-[210px] max-w-[280px] text-xs">
      <div className="pb-2 mb-2 border-b border-slate-100">
        <div className="font-semibold text-[#142B4A] leading-snug">{title}</div>
        {subtitle && <div className="text-[11px] text-[#64748B] mt-0.5">{subtitle}</div>}
      </div>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4">
            <span className="text-[#64748B]">{r.label}</span>
            <span
              className={`font-mono tabular-nums ${
                r.emphasis ? EMPHASIS_CLASS[r.emphasis] : 'text-[#1F2937] font-medium'
              }`}
            >
              {r.value}
            </span>
          </div>
        ))}
      </div>
      {footerNote && (
        <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-[#64748B]">
          {footerNote}
        </div>
      )}
    </div>
  );
};

interface GroupTooltipPayloadItem {
  payload?: {
    group?: string;
    label?: string;
    avgGrade?: number;
    medianGrade?: number;
    count?: number;
    pctOfTotal?: number;
    pct?: number;
    highPct?: number;
    lowPct?: number;
    minGrade?: number;
    maxGrade?: number;
  };
}

export const RechartsGroupTooltip: React.FC<{
  active?: boolean;
  payload?: GroupTooltipPayloadItem[];
  gradeLabel: string;
  tiersEnabled?: boolean;
}> = ({ active, payload, gradeLabel, tiersEnabled }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const d = payload[0].payload;
  const title = d.group ?? d.label ?? 'Selection';

  const rows: TooltipMetricRow[] = [];
  if (d.avgGrade !== undefined) {
    rows.push({ label: `Avg ${gradeLabel}`, value: formatNum(d.avgGrade, 2), emphasis: 'navy' });
  }
  if (d.medianGrade !== undefined) {
    rows.push({ label: 'Median', value: formatNum(d.medianGrade, 2) });
  }
  if (d.count !== undefined) {
    rows.push({ label: 'Records', value: d.count.toLocaleString() });
  }
  const share = d.pctOfTotal ?? d.pct;
  if (share !== undefined) {
    rows.push({ label: 'Share of Filtered', value: formatPct(share, 1) });
  }
  if (tiersEnabled && d.highPct !== undefined) {
    rows.push({ label: 'High Performance', value: formatPct(d.highPct, 1), emphasis: 'teal' });
  }
  if (tiersEnabled && d.lowPct !== undefined) {
    rows.push({ label: 'Low Performance', value: formatPct(d.lowPct, 1), emphasis: 'danger' });
  }

  return (
    <ReportPageTooltip
      title={title}
      subtitle="Report-Page Metric Summary"
      rows={rows}
      footerNote="Click bar to cross-filter visuals"
    />
  );
};
