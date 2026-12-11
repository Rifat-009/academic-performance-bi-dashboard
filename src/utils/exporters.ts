import * as XLSX from 'xlsx';
import { domToPng } from 'modern-screenshot';
import type { CleanRow, ColumnProfile } from '../types/analytics';

function safeFileSlug(text: string): string {
  return text
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function exportRowsToExcel(
  rows: CleanRow[],
  columns: string[],
  fileNamePrefix: string
): void {
  const projected = rows.map((r) => {
    const out: Record<string, string | number | null> = {};
    for (const c of columns) {
      out[c] = r[c] ?? null;
    }
    return out;
  });

  const ws = XLSX.utils.json_to_sheet(projected, { header: columns });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Cleaned_Data');
  const dateTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${safeFileSlug(fileNamePrefix)}_${dateTag}.xlsx`);
}

export function exportRowsToCsv(
  rows: CleanRow[],
  columns: string[],
  fileNamePrefix: string
): void {
  const escapeCsv = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return '';
    const s = String(val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [
    columns.map((c) => escapeCsv(c)).join(','),
    ...rows.map((r) => columns.map((c) => escapeCsv(r[c])).join(',')),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${safeFileSlug(fileNamePrefix)}_${dateTag}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getExportableColumns(
  profiles: ColumnProfile[],
  excludePii = false
): string[] {
  return profiles
    .filter((p) => p.included && (!excludePii || p.semanticRole !== 'pii'))
    .map((p) => p.name);
}

export async function captureElementAsPng(
  element: HTMLElement,
  pageTitle: string
): Promise<void> {
  const dataUrl = await domToPng(element, {
    scale: 2,
    backgroundColor: '#F5F7FB',
    filter: (node) => {
      if (node instanceof HTMLElement && node.classList.contains('no-screenshot')) {
        return false;
      }
      return true;
    },
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `AcademicBI_${safeFileSlug(pageTitle)}_${dateTag}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
