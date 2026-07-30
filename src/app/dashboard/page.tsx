import Link from "next/link";

export default function DashboardPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
      <p className="mt-1 text-sm text-slate-500">
        Phase 1 — foundation. Upload KYS forms and supplier product lists to get
        started.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link
          href="/dashboard/upload"
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm hover:border-slate-300"
        >
          <h2 className="font-medium text-slate-900">Upload documents</h2>
          <p className="mt-1 text-sm text-slate-500">
            Upload KYS <code>.docx</code> forms and product <code>.xlsx</code>{" "}
            lists to Supabase Storage.
          </p>
        </Link>

        <div className="rounded-xl border border-dashed border-slate-200 bg-white/50 p-6">
          <h2 className="font-medium text-slate-400">Suppliers</h2>
          <p className="mt-1 text-sm text-slate-400">
            Coming in Phase 2 — KYS extraction &amp; supplier list.
          </p>
        </div>
      </div>
    </div>
  );
}
