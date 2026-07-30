"use client";

import { useState } from "react";
import type { ExportFilters, ExportFormat } from "@/lib/export/types";

/**
 * Posts the current filter state to /api/export and downloads the file.
 * Reused across the Suppliers, Matches, Coverage, and Offered-products views.
 */
export function ExportButton({ filters }: { filters: ExportFilters }) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(format: ExportFormat) {
    setBusy(format);
    setError(null);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...filters, format }),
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

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-slate-500">Export</span>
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
    </div>
  );
}
