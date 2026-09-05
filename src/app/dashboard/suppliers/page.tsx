import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { buildQuery, DATASETS } from "@/lib/export/query";
import type { ExportFilters } from "@/lib/export/types";
import { ExportButton } from "@/components/export-button";
import { SuppliersFilterBar } from "./filter-bar";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  prospect: "bg-slate-100 text-slate-600",
  in_negotiation: "bg-amber-100 text-amber-700",
  active: "bg-emerald-100 text-emerald-700",
  under_review: "bg-blue-100 text-blue-700",
};

// Curated columns for the on-screen table — the full record (including every
// regulatory/technical/commercial/ethics/attachments detail and contacts) is
// on each supplier's detail page. Exports are NOT limited to this list — see
// the Export button below, which defaults to every column on the table.
const LIST_COLUMNS = [
  "legal_name",
  "country",
  "status",
  "evaluator",
  "manufacturing_type",
  "export_countries",
  "turnover_global",
  "turnover_export",
];

function filtersFromParams(sp: Record<string, string | undefined>): ExportFilters {
  const where: ExportFilters["where"] = {};
  if (sp.status) where.status = [sp.status];
  if (sp.country) where.country = sp.country;
  return {
    dataset: "suppliers",
    where,
    search: sp.q || undefined,
    dateFrom: sp.from || undefined,
    dateTo: sp.to || undefined,
  };
}

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const filters = filtersFromParams(sp);

  const supabase = await createClient();
  // Table display uses the curated column list; the export (below) is
  // independent and defaults to every column on the suppliers table.
  const { rows, columns } = await buildQuery(supabase, {
    ...filters,
    columns: LIST_COLUMNS,
  });

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Suppliers</h1>
          <p className="mt-1 text-sm text-slate-500">
            {rows.length} supplier{rows.length === 1 ? "" : "s"} match your
            filters. This table shows key fields — open a supplier for the full
            record, or use Export for every column.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ExportButton
            filters={filters}
            availableColumns={DATASETS.suppliers.columns}
            label="Suppliers"
          />
          <ExportButton
            filters={{ dataset: "supplier_contacts" }}
            availableColumns={DATASETS.supplier_contacts.columns}
            label="Contacts"
          />
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
        <SuppliersFilterBar />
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
                <td
                  colSpan={columns.length}
                  className="px-3 py-8 text-center text-slate-400"
                >
                  No suppliers yet. Upload a KYS form and process the job queue.
                </td>
              </tr>
            )}
            {rows.map((row, i) => (
              <tr key={i} className="hover:bg-slate-50">
                {columns.map((c) => (
                  <td key={c} className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {c === "legal_name" && row.id ? (
                      <Link
                        href={`/dashboard/suppliers/${row.id}`}
                        className="font-medium text-blue-700 underline-offset-2 hover:underline"
                      >
                        {String(row[c] ?? "")}
                      </Link>
                    ) : c === "status" && row[c] ? (
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${
                          STATUS_STYLE[String(row[c])] ?? "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {String(row[c]).replace(/_/g, " ")}
                      </span>
                    ) : (
                      formatCell(row[c])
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

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
