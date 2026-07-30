import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import type { PriorityProduct } from "@/lib/types";
import { AddPriorityForm, ImportPriorityForm } from "./forms";

export const dynamic = "force-dynamic";

const TIER_STYLE: Record<string, string> = {
  high: "bg-red-100 text-red-700",
  medium: "bg-amber-100 text-amber-700",
  low: "bg-slate-100 text-slate-600",
};

export default async function PriorityPage() {
  const supabase = await createClient();
  const admin = await isAdmin();

  const { data } = await supabase
    .from("priority_products")
    .select("*")
    .order("priority_tier", { ascending: true })
    .order("product_name", { ascending: true });

  const products = (data as PriorityProduct[] | null) ?? [];

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Priority products</h1>
      <p className="mt-1 text-sm text-slate-500">
        The list every supplier is matched against ({products.length} products).
      </p>

      {admin && (
        <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-white p-4">
          <AddPriorityForm />
          <div className="border-t border-slate-100 pt-4">
            <p className="mb-2 text-xs text-slate-500">
              Or bulk-import from a spreadsheet (columns: product, molecule,
              strength, form, tier):
            </p>
            <ImportPriorityForm />
          </div>
        </div>
      )}

      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              {["product", "molecule", "strength", "form", "tier"].map((h) => (
                <th key={h} className="px-3 py-2 text-left font-medium text-slate-600">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                  No priority products yet.
                </td>
              </tr>
            )}
            {products.map((p) => (
              <tr key={p.id}>
                <td className="px-3 py-2 font-medium text-slate-800">
                  {p.product_name}
                </td>
                <td className="px-3 py-2 text-slate-600">{p.molecule ?? "—"}</td>
                <td className="px-3 py-2 text-slate-600">{p.strength ?? "—"}</td>
                <td className="px-3 py-2 text-slate-600">{p.form ?? "—"}</td>
                <td className="px-3 py-2">
                  {p.priority_tier ? (
                    <span
                      className={`rounded px-2 py-0.5 text-xs ${
                        TIER_STYLE[p.priority_tier] ?? ""
                      }`}
                    >
                      {p.priority_tier}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
