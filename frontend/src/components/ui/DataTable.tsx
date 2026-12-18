import React, { useId, useMemo, useState } from 'react';
import { Download, FileText, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface ColumnDef<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
  exportValue?: (row: T) => string | number;
}

interface DataTableProps<T extends Record<string, any>> {
  caption: string;
  rows: T[];
  columns: ColumnDef<T>[];
  searchPlaceholder?: string;
  pageSize?: number;
  exportFilename?: string;
  emptyMessage?: string;
}

export function DataTable<T extends Record<string, any>>({
  caption,
  rows,
  columns,
  searchPlaceholder = 'Search records...',
  pageSize = 10,
  exportFilename = 'festora-2027-export',
  emptyMessage = 'No records found.'
}: DataTableProps<T>) {
  const captionId = useId();
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      columns.some((col) => {
        const val = col.exportValue ? col.exportValue(row) : row[col.key];
        return String(val ?? '').toLowerCase().includes(q);
      })
    );
  }, [rows, columns, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const exportCsv = () => {
    const headers = columns.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(',');
    const body = filtered
      .map((row) =>
        columns
          .map((c) => {
            const raw = c.exportValue ? c.exportValue(row) : row[c.key];
            return `"${String(raw ?? '').replace(/"/g, '""')}"`;
          })
          .join(',')
      )
      .join('\n');
    const blob = new Blob([`${headers}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFilename}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(`FESTORA 2027 — ${caption}`, 14, 16);
    autoTable(doc, {
      startY: 22,
      head: [columns.map((c) => c.label)],
      body: filtered.map((row) =>
        columns.map((c) => String(c.exportValue ? c.exportValue(row) : row[c.key] ?? ''))
      ),
      styles: { fontSize: 8 }
    });
    doc.save(`${exportFilename}.pdf`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <search className="relative flex-1 max-w-sm">
          <label htmlFor={searchId} className="visually-hidden">
            {searchPlaceholder}
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            className="min-h-11 w-full rounded-xl border border-white/10 bg-[#080e23] pl-9 pr-3 text-sm text-white placeholder:text-slate-400"
          />
        </search>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-slate-200 transition hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={exportPdf}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-indigo-400/25 bg-indigo-500/15 px-3 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/25"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            PDF
          </button>
        </div>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-wrapper rounded-2xl border border-white/10 bg-[#070c1e]/90"
      >
        <table className="fest-table text-sm">
          <caption id={captionId} className="visually-hidden">
            {caption}
          </caption>
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className="border-b border-white/10 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-slate-400">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              pageRows.map((row, rIdx) => (
                <tr key={row.id ?? rIdx} className="border-b border-white/5 hover:bg-white/[0.03]">
                  {columns.map((col, cIdx) => {
                    const content = col.render ? col.render(row) : String(row[col.key] ?? '—');
                    if (cIdx === 0) {
                      return (
                        <th
                          key={col.key}
                          scope="row"
                          className="border-b border-white/5 px-4 py-3 font-medium text-white"
                        >
                          {content}
                        </th>
                      );
                    }
                    return (
                      <td
                        key={col.key}
                        data-label={col.label}
                        className="border-b border-white/5 px-4 py-3 text-slate-300"
                      >
                        {content}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          Showing {pageRows.length} of {filtered.length} records
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span>
            Page {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 disabled:opacity-40"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
