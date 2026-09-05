"use client";

import { useState } from "react";
import type { ExportFilters, ExportFormat } from "@/lib/export/types";

/**
 * Posts the current filter state to /api/export and downloads the file.
 * Reused across the Suppliers, Matches, Coverage, and Offered-products views.
 * Optionally shows a column picker (plan §5.4).
 */
export function ExportButton({
  filters,
  availableColumns,
  label = "Export",
}: {
  filters: ExportFilters;
  availableColumns?: string[];
  label?: string;
}) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selected, setSelected] = useState<string[] | null>(null); // null = all

  async function run(format: ExportFormat) {
    setBusy(format);
    setError(null);
    try {
      const body: ExportFilters & { format: ExportFormat } = { ...filters, format };
      if (selected && selected.length > 0) body.columns = selected;
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const msg = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(msg.error ?? "Export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${filters.dataset}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }

  function toggle(col: string) {
    setSelected((prev) => {
      const base = prev ?? availableColumns ?? [];
      return base.includes(col)
        ? base.filter((c) => c !== col)
        : [...base, col];
    });
  }

  return (
    <div className="relative flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5">
      <span className="text-sm text-slate-500">{label}</span>
      {availableColumns && availableColumns.length > 0 && (
        <button
          onClick={() => setPickerOpen((o) => !o)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
        >
          Columns {selected ? `(${selected.length})` : ""}
        </button>
      )}
      <button
        onClick={() => run("csv")}
        disabled={busy !== null}
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
      >
        {busy === "csv" ? "…" : "CSV"}
      </button>
      <button
        onClick={() => run("xlsx")}
        disabled={busy !== null}
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
      >
        {busy === "xlsx" ? "…" : "Excel"}
      </button>
      {error && <span className="text-sm text-red-600">{error}</span>}

      {pickerOpen && availableColumns && (
        <div className="absolute right-0 top-10 z-20 w-56 rounded-md border border-slate-200 bg-white p-3 shadow-lg">
          <p className="mb-2 text-xs text-slate-500">Columns to export</p>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {availableColumns.map((col) => {
              const active = selected ? selected.includes(col) : true;
              return (
                <label
                  key={col}
                  className="flex items-center gap-2 text-sm text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggle(col)}
                  />
                  {col.replace(/_/g, " ")}
                </label>
              );
            })}
          </div>
          <button
            onClick={() => setSelected(null)}
            className="mt-2 text-xs text-slate-500 underline"
          >
            Reset to all
          </button>
        </div>
      )}
    </div>
  );
}
