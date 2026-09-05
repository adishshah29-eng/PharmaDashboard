"use client";

import { useState } from "react";
import Link from "next/link";

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * Renders every column of a dataset with a client-side show/hide toggle —
 * hiding a column only affects what's on screen, never what Export sends
 * (Export always offers every column, per DATASETS[dataset].columns).
 */
// Row-link target per dataset — only suppliers currently has a detail page.
// Kept as data (not a function prop) so this stays a plain Client Component
// boundary: Server Components cannot pass functions to Client Components.
const LINK_COLUMN: Record<string, string> = {
  suppliers: "legal_name",
};

export function DatasetTable({
  rows,
  columns,
  dataset,
}: {
  rows: Record<string, unknown>[];
  columns: string[];
  dataset: string;
}) {
  const linkColumn = LINK_COLUMN[dataset];
  const linkHref = (row: Record<string, unknown>) =>
    dataset === "suppliers" && row.id ? `/dashboard/suppliers/${row.id}` : null;
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [pickerOpen, setPickerOpen] = useState(false);
  const visibleColumns = columns.filter((c) => !hidden.has(c));

  function toggle(col: string) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(col)) next.delete(col);
      else next.add(col);
      return next;
    });
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-end">
        <div className="relative">
          <button
            onClick={() => setPickerOpen((o) => !o)}
            className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
          >
            Show/hide columns ({visibleColumns.length}/{columns.length})
          </button>
          {pickerOpen && (
            <div className="absolute right-0 top-8 z-20 max-h-72 w-56 overflow-y-auto rounded-md border border-slate-200 bg-white p-3 shadow-lg">
              {columns.map((col) => (
                <label key={col} className="flex items-center gap-2 py-0.5 text-sm text-slate-700">
                  <input type="checkbox" checked={!hidden.has(col)} onChange={() => toggle(col)} />
                  {col.replace(/_/g, " ")}
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              {visibleColumns.map((c) => (
                <th key={c} className="whitespace-nowrap px-3 py-2 text-left font-medium text-slate-600">
                  {c.replace(/_/g, " ")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && (
              <tr>
                <td colSpan={visibleColumns.length || 1} className="px-3 py-8 text-center text-slate-400">
                  No rows.
                </td>
              </tr>
            )}
            {rows.map((row, i) => (
              <tr key={i} className="hover:bg-slate-50">
                {visibleColumns.map((c) => {
                  const href = c === linkColumn ? linkHref?.(row) ?? null : null;
                  return (
                    <td key={c} className="whitespace-nowrap px-3 py-2 text-slate-700">
                      {href ? (
                        <Link href={href} className="font-medium text-slate-900 underline-offset-2 hover:underline">
                          {formatCell(row[c])}
                        </Link>
                      ) : (
                        formatCell(row[c])
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
