import { createClient } from "@/lib/supabase/server";
import { ExportButton } from "@/components/export-button";
import { DATASETS } from "@/lib/export/query";
import type { ExportFilters } from "@/lib/export/types";

export const dynamic = "force-dynamic";

interface CoverageRow {
  priority_product_id: string;
  product_name: string | null;
  priority_tier: string | null;
  molecule: string | null;
  supplier: string | null;
  match_type: string | null;
}

const CELL: Record<string, string> = {
  full: "bg-green-500",
  partial_component: "bg-amber-400",
};

// Rank so "best" match wins when a supplier has multiple rows for a product.
const RANK: Record<string, number> = { full: 2, partial_component: 1 };

export default async function CoveragePage() {
  const supabase = await createClient();
  const { data } = await supabase.from("coverage_matrix").select("*");
  const rows = (data as CoverageRow[] | null) ?? [];

  // Distinct suppliers (covered ones only).
  const suppliers = Array.from(
    new Set(rows.filter((r) => r.supplier).map((r) => r.supplier as string)),
  ).sort();

  // Pivot: product -> { tier, molecule, cells: supplier -> best match_type }.
  const products = new Map<
    string,
    { name: string; tier: string | null; molecule: string | null; cells: Record<string, string> }
  >();
  for (const r of rows) {
    const key = r.priority_product_id;
    if (!products.has(key)) {
      products.set(key, {
        name: r.product_name ?? "—",
        tier: r.priority_tier,
        molecule: r.molecule,
        cells: {},
      });
    }
    if (r.supplier && r.match_type) {
      const entry = products.get(key)!;
      const prev = entry.cells[r.supplier];
      if (!prev || (RANK[r.match_type] ?? 0) > (RANK[prev] ?? 0)) {
        entry.cells[r.supplier] = r.match_type;
      }
    }
  }

  const productList = Array.from(products.values());
  const gaps = productList.filter(
    (p) => !Object.values(p.cells).some((m) => m === "full"),
  );

  const filters: ExportFilters = { dataset: "coverage" };

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Cross-supplier coverage
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {productList.length} priority products × {suppliers.length}{" "}
            suppliers.
          </p>
        </div>
        <ExportButton filters={filters} availableColumns={DATASETS.coverage.columns} />
      </div>

      {/* Gap list */}
      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-medium text-slate-900">
          Uncovered ({gaps.length})
        </h2>
        <p className="text-xs text-slate-500">
          Priority products with no full match from any supplier.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {gaps.map((p, i) => (
            <span
              key={i}
              className="rounded-full bg-red-50 px-3 py-1 text-xs text-red-700"
            >
              {p.name}
            </span>
          ))}
          {gaps.length === 0 && (
            <span className="text-sm text-slate-400">
              Every priority product has a full match.
            </span>
          )}
        </div>
      </section>

      {/* Heatmap */}
      <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-green-500" /> Full
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-amber-400" /> Partial
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-slate-100" /> None
        </span>
      </div>

      <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full border-collapse text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left font-medium text-slate-600">
                Priority product
              </th>
              {suppliers.map((s) => (
                <th
                  key={s}
                  className="px-2 py-2 text-left font-medium text-slate-600"
                >
                  <div className="max-w-[8rem] truncate" title={s}>
                    {s}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {productList.map((p, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="sticky left-0 z-10 bg-white px-3 py-2 text-slate-800">
                  {p.name}
                  {p.tier && (
                    <span className="ml-2 text-xs text-slate-400">{p.tier}</span>
                  )}
                </td>
                {suppliers.map((s) => {
                  const m = p.cells[s];
                  return (
                    <td key={s} className="px-2 py-2">
                      <span
                        className={`inline-block h-4 w-4 rounded ${
                          m ? CELL[m] : "bg-slate-100"
                        }`}
                        title={m ? m.replace(/_/g, " ") : "none"}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
            {productList.length === 0 && (
              <tr>
                <td className="px-3 py-8 text-center text-slate-400" colSpan={1}>
                  No priority products yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
