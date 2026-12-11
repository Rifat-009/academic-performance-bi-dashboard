import React, { useMemo, useState } from 'react';
import type { CleanRow } from '../types/analytics';
import {
  computeCorrelationPair,
  describeCorrelationStrength,
  type CorrelationPair,
} from '../utils/stats';
import { ReportPageTooltip } from './CustomTooltip';

interface CorrelationHeatmapProps {
  rows: CleanRow[];
  numericColumns: string[];
  primaryGradeColumn: string;
  selectedPair?: { colX: string; colY: string } | null;
  onSelectPair?: (colX: string, colY: string) => void;
}

function getCorrelationCellStyle(r: number | null, isDiagonal: boolean): {
  bg: string;
  text: string;
} {
  if (isDiagonal) {
    return { bg: '#142B4A', text: '#FFFFFF' };
  }
  if (r === null) {
    return { bg: '#F8FAFC', text: '#94A3B8' };
  }
  const abs = Math.abs(r);
  if (r >= 0) {
    if (abs >= 0.7) return { bg: '#1E40AF', text: '#FFFFFF' };
    if (abs >= 0.45) return { bg: '#2563EB', text: '#FFFFFF' };
    if (abs >= 0.25) return { bg: '#93C5FD', text: '#142B4A' };
    if (abs >= 0.1) return { bg: '#DBEAFE', text: '#142B4A' };
    return { bg: '#F8FAFC', text: '#475569' };
  } else {
    if (abs >= 0.7) return { bg: '#B91C1C', text: '#FFFFFF' };
    if (abs >= 0.45) return { bg: '#DC2626', text: '#FFFFFF' };
    if (abs >= 0.25) return { bg: '#FCA5A5', text: '#7F1D1D' };
    if (abs >= 0.1) return { bg: '#FEE2E2', text: '#991B1B' };
    return { bg: '#F8FAFC', text: '#475569' };
  }
}

export const CorrelationHeatmap: React.FC<CorrelationHeatmapProps> = ({
  rows,
  numericColumns,
  primaryGradeColumn,
  selectedPair,
  onSelectPair,
}) => {
  const [hovered, setHovered] = useState<CorrelationPair | null>(null);

  const columns = useMemo(() => {
    const ordered = [...numericColumns];
    const gradeIdx = ordered.indexOf(primaryGradeColumn);
    if (gradeIdx > 0) {
      ordered.splice(gradeIdx, 1);
      ordered.unshift(primaryGradeColumn);
    }
    return ordered.slice(0, 9);
  }, [numericColumns, primaryGradeColumn]);

  const matrix = useMemo(() => {
    const map = new Map<string, CorrelationPair>();
    for (let i = 0; i < columns.length; i++) {
      for (let j = 0; j < columns.length; j++) {
        const key = `${columns[i]}__${columns[j]}`;
        if (i === j) {
          map.set(key, {
            colX: columns[i],
            colY: columns[j],
            r: 1,
            rSquared: 1,
            slope: 1,
            intercept: 0,
            n: rows.length,
          });
        } else {
          map.set(key, computeCorrelationPair(rows, columns[i], columns[j]));
        }
      }
    }
    return map;
  }, [rows, columns]);

  if (columns.length < 2) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-[#64748B] text-center px-4">
        At least two numeric columns are required to compute a Pearson correlation matrix.
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-[11px] font-medium text-[#64748B] min-w-[110px]">
                Variable
              </th>
              {columns.map((col) => (
                <th
                  key={col}
                  title={col}
                  className="p-1.5 text-center text-[11px] font-medium text-[#1F2937] max-w-[92px] truncate"
                >
                  {col.length > 11 ? `${col.slice(0, 10)}…` : col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {columns.map((rowCol) => (
              <tr key={rowCol}>
                <td
                  title={rowCol}
                  className={`p-1.5 text-[11px] font-medium truncate max-w-[130px] ${
                    rowCol === primaryGradeColumn ? 'text-[#2563EB] font-semibold' : 'text-[#1F2937]'
                  }`}
                >
                  {rowCol}
                </td>
                {columns.map((colCol) => {
                  const pair = matrix.get(`${rowCol}__${colCol}`)!;
                  const isDiag = rowCol === colCol;
                  const style = getCorrelationCellStyle(pair.r, isDiag);
                  const isSelected =
                    !isDiag &&
                    selectedPair &&
                    ((selectedPair.colX === rowCol && selectedPair.colY === colCol) ||
                      (selectedPair.colX === colCol && selectedPair.colY === rowCol));

                  return (
                    <td key={colCol} className="p-0">
                      <button
                        type="button"
                        disabled={isDiag}
                        onClick={() => {
                          if (!isDiag && onSelectPair) {
                            // Prefer setting primary grade on Y axis if involved
                            if (rowCol === primaryGradeColumn) {
                              onSelectPair(colCol, rowCol);
                            } else {
                              onSelectPair(rowCol, colCol);
                            }
                          }
                        }}
                        onMouseEnter={() => setHovered(pair)}
                        onMouseLeave={() => setHovered(null)}
                        style={{ backgroundColor: style.bg, color: style.text }}
                        className={`w-full h-10 rounded flex items-center justify-center font-mono tabular-nums text-[11px] font-medium transition-transform duration-150 ${
                          isDiag
                            ? 'cursor-default'
                            : 'cursor-pointer hover:opacity-90'
                        } ${isSelected ? 'ring-2 ring-[#0F766E] ring-offset-1' : ''}`}
                      >
                        {pair.r === null ? '—' : pair.r.toFixed(2)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Diverging scale legend + non-causation disclosure */}
      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#64748B]">
        <div className="flex items-center gap-2">
          <span>-1.0</span>
          <div className="flex items-center h-2.5 w-32 rounded-xs overflow-hidden border border-slate-200">
            <span className="flex-1 h-full bg-[#B91C1C]" />
            <span className="flex-1 h-full bg-[#FCA5A5]" />
            <span className="flex-1 h-full bg-[#F8FAFC]" />
            <span className="flex-1 h-full bg-[#93C5FD]" />
            <span className="flex-1 h-full bg-[#1E40AF]" />
          </div>
          <span>+1.0 (Pearson r)</span>
        </div>
        <span>
          Statistical associations reflect observed correlation only, not proof of causation.
        </span>
      </div>

      {hovered && hovered.colX !== hovered.colY && (
        <div className="pointer-events-none absolute z-30 top-2 right-2">
          <ReportPageTooltip
            title={`${hovered.colX} vs ${hovered.colY}`}
            subtitle={describeCorrelationStrength(hovered.r)}
            rows={[
              {
                label: 'Pearson r',
                value: hovered.r !== null ? hovered.r.toFixed(3) : '—',
                emphasis:
                  hovered.r !== null && hovered.r >= 0.3
                    ? 'teal'
                    : hovered.r !== null && hovered.r <= -0.3
                    ? 'danger'
                    : 'navy',
              },
              {
                label: 'R² (Variance Shared)',
                value: hovered.rSquared !== null ? `${(hovered.rSquared * 100).toFixed(1)}%` : '—',
              },
              { label: 'Paired Records (n)', value: hovered.n.toLocaleString() },
            ]}
            footerNote="Click cell to inspect scatter plot & trendline"
          />
        </div>
      )}
    </div>
  );
};
