import React, { useState } from 'react';
import type { GroupSummary } from '../utils/stats';
import { formatNum } from '../utils/stats';
import { ReportPageTooltip } from './CustomTooltip';

interface BoxPlotChartProps {
  groups: GroupSummary[];
  gradeLabel: string;
  activeGroup?: string | null;
  onSelectGroup?: (group: string) => void;
}

export const BoxPlotChart: React.FC<BoxPlotChartProps> = ({
  groups,
  gradeLabel,
  activeGroup,
  onSelectGroup,
}) => {
  const [hovered, setHovered] = useState<{
    group: GroupSummary;
    x: number;
    y: number;
  } | null>(null);

  if (groups.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-xs text-[#64748B]">
        Not enough grouped grade records to render a box plot.
      </div>
    );
  }

  const displayed = groups.slice(0, 10);
  const globalMin = Math.min(...displayed.map((g) => g.minGrade));
  const globalMax = Math.max(...displayed.map((g) => g.maxGrade));
  const pad = Math.max((globalMax - globalMin) * 0.08, 0.5);
  const minVal = globalMin - pad;
  const maxVal = globalMax + pad;
  const span = maxVal - minVal || 1;

  const width = 680;
  const height = 270;
  const margin = { top: 18, right: 20, bottom: 52, left: 48 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const yScale = (v: number) => margin.top + plotH - ((v - minVal) / span) * plotH;
  const colW = plotW / displayed.length;
  const boxW = Math.min(40, Math.max(16, colW * 0.48));

  const ticks = 5;
  const yTicks = Array.from({ length: ticks + 1 }, (_, i) => minVal + (span * i) / ticks);

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[270px] overflow-visible select-none"
        role="img"
        aria-label={`Box plot of ${gradeLabel} distribution by group`}
      >
        {/* Horizontal gridlines */}
        {yTicks.map((t, i) => {
          const y = yScale(t);
          return (
            <g key={i}>
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={y}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="3 3"
              />
              <text
                x={margin.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#64748B] text-[10px] font-mono"
              >
                {formatNum(t, 1)}
              </text>
            </g>
          );
        })}

        {/* Box-and-whisker groups */}
        {displayed.map((g, idx) => {
          const cx = margin.left + idx * colW + colW / 2;
          const yLowW = yScale(g.lowerWhisker);
          const yHighW = yScale(g.upperWhisker);
          const yQ1 = yScale(g.q1);
          const yQ3 = yScale(g.q3);
          const yMed = yScale(g.medianGrade);
          const yMean = yScale(g.avgGrade);
          const isSelected = activeGroup === g.group;
          const isDimmed = Boolean(activeGroup && !isSelected);

          return (
            <g
              key={g.group}
              className="cursor-pointer transition-opacity duration-150"
              opacity={isDimmed ? 0.35 : 1}
              onClick={() => onSelectGroup?.(g.group)}
              onMouseEnter={() => setHovered({ group: g, x: cx, y: yQ3 })}
              onMouseLeave={() => setHovered(null)}
            >
              {/* Invisible hit region */}
              <rect
                x={margin.left + idx * colW + 2}
                y={margin.top}
                width={Math.max(colW - 4, 12)}
                height={plotH}
                fill="transparent"
              />

              {/* Whisker vertical line */}
              <line
                x1={cx}
                x2={cx}
                y1={yHighW}
                y2={yLowW}
                stroke="#142B4A"
                strokeWidth={1.5}
              />

              {/* Whisker caps */}
              <line
                x1={cx - boxW * 0.35}
                x2={cx + boxW * 0.35}
                y1={yHighW}
                y2={yHighW}
                stroke="#142B4A"
                strokeWidth={1.5}
              />
              <line
                x1={cx - boxW * 0.35}
                x2={cx + boxW * 0.35}
                y1={yLowW}
                y2={yLowW}
                stroke="#142B4A"
                strokeWidth={1.5}
              />

              {/* IQR Box (Q1 to Q3) */}
              <rect
                x={cx - boxW / 2}
                y={yQ3}
                width={boxW}
                height={Math.max(yQ1 - yQ3, 2)}
                rx={3}
                fill={isSelected ? '#2563EB' : '#DBEAFE'}
                stroke={isSelected ? '#142B4A' : '#2563EB'}
                strokeWidth={1.5}
              />

              {/* Median line */}
              <line
                x1={cx - boxW / 2}
                x2={cx + boxW / 2}
                y1={yMed}
                y2={yMed}
                stroke={isSelected ? '#FFFFFF' : '#142B4A'}
                strokeWidth={2.2}
              />

              {/* Mean diamond */}
              <polygon
                points={`${cx},${yMean - 4} ${cx + 4},${yMean} ${cx},${yMean + 4} ${cx - 4},${yMean}`}
                fill="#0F766E"
                stroke="#FFFFFF"
                strokeWidth={0.8}
              />

              {/* Outliers */}
              {g.outliers.slice(0, 12).map((o, oIdx) => (
                <circle
                  key={oIdx}
                  cx={cx}
                  cy={yScale(o)}
                  r={2.5}
                  fill="#DC2626"
                  fillOpacity={0.75}
                />
              ))}

              {/* X-axis label */}
              <text
                x={cx}
                y={height - margin.bottom + 18}
                textAnchor="middle"
                className="fill-[#1F2937] text-[10px]"
              >
                {g.group.length > 12 ? `${g.group.slice(0, 11)}…` : g.group}
              </text>
              <text
                x={cx}
                y={height - margin.bottom + 32}
                textAnchor="middle"
                className="fill-[#64748B] text-[9px] font-mono"
              >
                n={g.count}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="mt-1 flex flex-wrap items-center justify-end gap-4 text-[11px] text-[#64748B]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-2.5 bg-[#DBEAFE] border border-[#2563EB] rounded-xs inline-block" />
          IQR (Q1–Q3)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#142B4A] inline-block" />
          Median
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 bg-[#0F766E] rotate-45 inline-block" />
          Mean
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#DC2626] inline-block" />
          Outlier
        </span>
      </div>

      {/* Hover Report-Page Tooltip */}
      {hovered && (
        <div
          className="pointer-events-none absolute z-30 top-2 right-2"
        >
          <ReportPageTooltip
            title={hovered.group.group}
            subtitle={`${gradeLabel} Five-Number Summary`}
            rows={[
              { label: 'Max', value: formatNum(hovered.group.maxGrade, 2) },
              { label: 'Q3 (75th)', value: formatNum(hovered.group.q3, 2) },
              { label: 'Median (50th)', value: formatNum(hovered.group.medianGrade, 2), emphasis: 'navy' },
              { label: 'Mean', value: formatNum(hovered.group.avgGrade, 2), emphasis: 'teal' },
              { label: 'Q1 (25th)', value: formatNum(hovered.group.q1, 2) },
              { label: 'Min', value: formatNum(hovered.group.minGrade, 2) },
              { label: 'Records', value: hovered.group.count.toLocaleString() },
            ]}
            footerNote="Click box to cross-filter page"
          />
        </div>
      )}
    </div>
  );
};
