import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import { loadSupplierMatchReport } from "@/lib/match-report-data";
import type { MatchReportRow } from "@/lib/export/match-report";
import { SyncButton } from "./sync-button";
import { ReportExportButton } from "./report-export-button";

export const dynamic = "force-dynamic";

function MatchTable({ rows }: { rows: MatchReportRow[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            {["Priority", "Requested Product", "Form", "Pack", "Supplier Product", "Supplier Form/Pack", "Dossier", "Remarks"].map(
              (h) => (
                <th key={h} className="whitespace-nowrap px-3 py-2 text-left font-medium text-slate-600">
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="px-3 py-2 text-slate-600">{r.priority_tier ?? "—"}</td>
              <td className="px-3 py-2 text-slate-800">{r.requested_product ?? "—"}</td>
              <td className="px-3 py-2 text-slate-600">{r.requested_form ?? "—"}</td>
              <td className="px-3 py-2 text-slate-600">{r.requested_pack ?? "—"}</td>
              <td className="px-3 py-2 text-slate-800">{r.matched_product ?? "—"}</td>
              <td className="px-3 py-2 text-slate-600">{r.matched_form_pack || "—"}</td>
              <td className="px-3 py-2 text-slate-600">{r.dossier_status ?? "—"}</td>
              <td className="px-3 py-2 text-slate-600">{r.remarks ?? "—"}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={8} className="px-3 py-6 text-center text-slate-400">
                None.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default async function MatchReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const report = await loadSupplierMatchReport(supabase, id);
  if (!report) notFound();

  const admin = await isAdmin();

  return (
    <div>
      <Link
        href={`/dashboard/suppliers/${id}`}
        className="text-sm text-slate-500 hover:text-slate-900"
      >
        ← {report.company}
      </Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Match report</h1>
        <div className="flex items-center gap-3">
          <ReportExportButton supplierId={id} company={report.company} />
          {admin && <SyncButton supplierId={id} />}
        </div>
      </div>

      <div className="mt-4 grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Company</dt>
          <dd className="mt-0.5 text-sm text-slate-800">{report.summary.company}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">List date</dt>
          <dd className="mt-0.5 text-sm text-slate-800">
            {report.summary.productListDate
              ? new Date(report.summary.productListDate).toLocaleDateString()
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Total products</dt>
          <dd className="mt-0.5 text-sm text-slate-800">{report.summary.totalProducts}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Exact matches</dt>
          <dd className="mt-0.5 text-sm text-slate-800">{report.summary.exactMatches}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Portfolio fit %</dt>
          <dd className="mt-0.5 text-sm text-slate-800">
            {report.summary.portfolioFitPercent.toFixed(1)}%
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Rubric tier</dt>
          <dd className="mt-0.5 text-sm text-slate-800">{report.summary.rubricTier}</dd>
        </div>
      </div>

      <h2 className="mt-6 font-medium text-slate-900">
        Full matches ({report.fullMatches.length})
      </h2>
      <div className="mt-2">
        <MatchTable rows={report.fullMatches} />
      </div>

      <h2 className="mt-6 font-medium text-slate-900">
        Partial matches ({report.partialMatches.length})
      </h2>
      <div className="mt-2">
        <MatchTable rows={report.partialMatches} />
      </div>
    </div>
  );
}
