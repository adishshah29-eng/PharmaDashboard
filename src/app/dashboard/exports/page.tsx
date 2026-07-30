import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

interface ExportRow {
  id: string;
  exported_by: string | null;
  dataset: string | null;
  format: string | null;
  filters: Record<string, unknown> | null;
  row_count: number | null;
  created_at: string;
}

export default async function ExportsPage() {
  if (!(await isAdmin())) redirect("/dashboard");

  const supabase = await createClient();
  const { data } = await supabase
    .from("export_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data as ExportRow[] | null) ?? [];

  const { data: profileData } = await supabase
    .from("profiles")
    .select("id, full_name, role, created_at");
  const nameById = new Map(
    ((profileData as Profile[] | null) ?? []).map((p) => [p.id, p.full_name]),
  );

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Export audit</h1>
      <p className="mt-1 text-sm text-slate-500">
        Every export writes an audit row — who, which dataset, which filters,
        how many rows.
      </p>

      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              {["when", "who", "dataset", "format", "rows", "filters"].map((h) => (
                <th key={h} className="px-3 py-2 text-left font-medium text-slate-600">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                  No exports yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                  {new Date(r.created_at).toLocaleString()}
                </td>
                <td className="px-3 py-2 text-slate-700">
                  {(r.exported_by && nameById.get(r.exported_by)) ??
                    r.exported_by?.slice(0, 8) ??
                    "—"}
                </td>
                <td className="px-3 py-2 text-slate-700">{r.dataset ?? "—"}</td>
                <td className="px-3 py-2 uppercase text-slate-500">
                  {r.format ?? "—"}
                </td>
                <td className="px-3 py-2 text-slate-700">{r.row_count ?? 0}</td>
                <td className="max-w-md truncate px-3 py-2 text-slate-400">
                  {r.filters ? JSON.stringify(r.filters) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
