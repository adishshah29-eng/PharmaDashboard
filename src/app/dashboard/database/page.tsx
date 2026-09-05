import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { buildQuery, DATASETS } from "@/lib/export/query";
import type { ExportDataset, ExportFilters } from "@/lib/export/types";
import { ExportButton } from "@/components/export-button";
import { DatasetTable } from "./dataset-table";

export const dynamic = "force-dynamic";

const TABS: { dataset: ExportDataset; label: string }[] = [
  { dataset: "suppliers", label: "Suppliers" },
  { dataset: "priority_products", label: "Priority products" },
  { dataset: "offered_products", label: "Offered products" },
  { dataset: "matches", label: "Matches" },
  { dataset: "coverage", label: "Coverage" },
  { dataset: "supplier_contacts", label: "Contacts" },
];

function isDataset(v: string | undefined): v is ExportDataset {
  return !!v && v in DATASETS;
}

export default async function DatabasePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const dataset: ExportDataset = isDataset(sp.dataset) ? sp.dataset : "suppliers";

  const filters: ExportFilters = {
    dataset,
    search: sp.q || undefined,
  };

  const supabase = await createClient();
  const { rows, columns } = await buildQuery(supabase, filters);

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Database</h1>
      <p className="mt-1 text-sm text-slate-500">
        Every row, every column — filter, browse, and export whatever you
        need. This is the full record; individual pages (Suppliers, Matches,
        Coverage…) show curated views for day-to-day use.
      </p>

      <div className="mt-4 flex flex-wrap gap-2 border-b border-slate-200">
        {TABS.map((t) => (
          <Link
            key={t.dataset}
            href={`/dashboard/database?dataset=${t.dataset}`}
            className={`rounded-t-md border-b-2 px-3 py-2 text-sm transition-colors ${
              dataset === t.dataset
                ? "border-blue-600 font-medium text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <form className="flex items-center gap-2">
          <input type="hidden" name="dataset" value={dataset} />
          <input
            type="search"
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Search…"
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Search
          </button>
        </form>
        <ExportButton filters={filters} availableColumns={DATASETS[dataset].columns} label={TABS.find((t) => t.dataset === dataset)?.label} />
      </div>

      <p className="mt-3 text-sm text-slate-500">
        {rows.length} row{rows.length === 1 ? "" : "s"}, {columns.length} column
        {columns.length === 1 ? "" : "s"}.
      </p>

      <div className="mt-2">
        <DatasetTable rows={rows} columns={columns} dataset={dataset} />
      </div>
    </div>
  );
}
