import { createClient } from "@/lib/supabase/server";
import { buildQuery, DATASETS } from "@/lib/export/query";
import type { ExportFilters } from "@/lib/export/types";
import { ExportButton } from "@/components/export-button";
import { MatchesFilterBar } from "./filter-bar";

export const dynamic = "force-dynamic";

function filtersFromParams(sp: Record<string, string | undefined>): ExportFilters {
  const where: ExportFilters["where"] = {};
  if (sp.match_type) where.match_type = [sp.match_type];
  if (sp.priority_tier) where.priority_tier = [sp.priority_tier];
  return {
    dataset: "matches",
    where,
    search: sp.q || undefined,
  };
}

const LIST_COLUMNS = [
  "product_name",
  "molecule",
  "priority_tier",
  "supplier",
  "match_type",
  "dossier_status",
  "price_fob",
  "confidence",
  "created_at",
];

export default async function MatchesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const filters = filtersFromParams(sp);

  const supabase = await createClient();
  const { rows, columns } = await buildQuery(supabase, {
    ...filters,
    columns: LIST_COLUMNS,
  });

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Matches</h1>
          <p className="mt-1 text-sm text-slate-500">
            {rows.length} match{rows.length === 1 ? "" : "es"} across all
            suppliers.
          </p>
        </div>
        <ExportButton
          filters={filters}
          availableColumns={DATASETS.matches.columns}
        />
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
        <MatchesFilterBar />
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              {columns.map((c) => (
                <th
                  key={c}
                  className="whitespace-nowrap px-3 py-2 text-left font-medium text-slate-600"
                >
                  {c.replace(/_/g, " ")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-3 py-8 text-center text-slate-400">
                  No matches yet.
                </td>
              </tr>
            )}
            {rows.map((row, i) => (
              <tr key={i} className="hover:bg-slate-50">
                {columns.map((c) => (
                  <td key={c} className="px-3 py-2 text-slate-700">
                    {c === "match_type" ? (
                      <MatchBadge value={String(row[c] ?? "")} />
                    ) : (
                      cell(row[c])
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MatchBadge({ value }: { value: string }) {
  const styles =
    value === "full"
      ? "bg-green-100 text-green-700"
      : value === "partial_component"
        ? "bg-amber-100 text-amber-700"
        : "bg-slate-100 text-slate-600";
  return (
    <span className={`rounded px-2 py-0.5 text-xs ${styles}`}>
      {value.replace(/_/g, " ") || "—"}
    </span>
  );
}

function cell(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
