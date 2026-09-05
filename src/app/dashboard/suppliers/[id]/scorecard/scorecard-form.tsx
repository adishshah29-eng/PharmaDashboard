"use client";

import { useMemo, useState, useTransition } from "react";
import { generateScorecard, saveScorecardScore } from "./scorecard-actions";

export interface ScorecardRowData {
  categoryId: string;
  key: string;
  label: string;
  weight: number;
  score: number | null;
  aiSuggestedScore: number | null;
  aiReasoning: string | null;
  remarks: string;
}

const TIER_THRESHOLDS = [
  { min: 45, tier: "Strategic Partner" },
  { min: 35, tier: "Preferred" },
  { min: 30, tier: "Conditional approval" },
  { min: -Infinity, tier: "Reject / re-evaluate" },
];

function tierFor(total: number): string {
  return TIER_THRESHOLDS.find((t) => total >= t.min)!.tier;
}

function Row({
  supplierId,
  row,
  onChange,
}: {
  supplierId: string;
  row: ScorecardRowData;
  onChange: (categoryId: string, score: number | null, remarks: string) => void;
}) {
  const [remarks, setRemarks] = useState(row.remarks);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save(score: number | null, nextRemarks: string) {
    setError(null);
    onChange(row.categoryId, score, nextRemarks);
    startTransition(async () => {
      const res = await saveScorecardScore(supplierId, row.categoryId, score, nextRemarks);
      if (res.error) setError(res.error);
    });
  }

  return (
    <tr className="align-top">
      <td className="px-3 py-3">
        <div className="text-sm font-medium text-slate-800">{row.label}</div>
        {row.aiReasoning && (
          <div className="mt-1 text-xs text-slate-500">
            AI: {row.aiSuggestedScore ?? "no evidence"} — {row.aiReasoning}
          </div>
        )}
      </td>
      <td className="px-3 py-3 text-sm text-slate-600">{row.weight}</td>
      <td className="px-3 py-3">
        <select
          value={row.score ?? ""}
          onChange={(e) => save(e.target.value === "" ? null : Number(e.target.value), remarks)}
          disabled={isPending}
          className="w-16 rounded-md border border-slate-300 px-2 py-1 text-sm"
        >
          <option value="">—</option>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-3">
        <input
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          onBlur={() => save(row.score, remarks)}
          placeholder="Remarks"
          className="w-full rounded-md border border-slate-300 px-2 py-1 text-sm"
        />
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </td>
    </tr>
  );
}

export function ScorecardForm({
  supplierId,
  initialRows,
  canEdit,
}: {
  supplierId: string;
  initialRows: ScorecardRowData[];
  canEdit: boolean;
}) {
  const [rows, setRows] = useState(initialRows);
  const [genPending, startGen] = useTransition();
  const [genError, setGenError] = useState<string | null>(null);

  function handleChange(categoryId: string, score: number | null, remarks: string) {
    setRows((prev) =>
      prev.map((r) => (r.categoryId === categoryId ? { ...r, score, remarks } : r)),
    );
  }

  const total = useMemo(
    () => rows.reduce((sum, r) => sum + (r.weight * (r.score ?? 0)) / 5, 0),
    [rows],
  );
  const scoredCount = rows.filter((r) => r.score !== null).length;

  function handleGenerate() {
    setGenError(null);
    startGen(async () => {
      const res = await generateScorecard(supplierId);
      if (res.error) setGenError(res.error);
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <div className="text-2xl font-semibold text-slate-900">
            {total.toFixed(1)}{" "}
            <span className="text-sm font-normal text-slate-500">/ 110</span>
          </div>
          <div className="mt-1 text-sm text-slate-600">
            Tier:{" "}
            <span className="font-medium text-slate-900">{tierFor(total)}</span>
            <span className="ml-2 text-slate-400">
              ({scoredCount}/{rows.length} categories scored)
            </span>
          </div>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            {genError && <span className="text-sm text-red-600">{genError}</span>}
            <button
              onClick={handleGenerate}
              disabled={genPending}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {genPending ? "Queuing…" : "Generate / regenerate AI suggestions"}
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              {["Category", "Weight", "Score (0-5)", "Remarks"].map((h) => (
                <th key={h} className="px-3 py-2 text-left font-medium text-slate-600">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) =>
              canEdit ? (
                <Row key={row.categoryId} supplierId={supplierId} row={row} onChange={handleChange} />
              ) : (
                <tr key={row.categoryId}>
                  <td className="px-3 py-3 text-sm text-slate-800">{row.label}</td>
                  <td className="px-3 py-3 text-sm text-slate-600">{row.weight}</td>
                  <td className="px-3 py-3 text-sm text-slate-600">{row.score ?? "—"}</td>
                  <td className="px-3 py-3 text-sm text-slate-600">{row.remarks || "—"}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
