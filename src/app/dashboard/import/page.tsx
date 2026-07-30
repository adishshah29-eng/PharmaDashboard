import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { ImportForm } from "./import-form";

export const dynamic = "force-dynamic";

export default async function ImportPage() {
  if (!(await isAdmin())) redirect("/dashboard");

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold text-slate-900">
        Import KYS database
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        Bulk-import an already-structured KYS Database spreadsheet — one supplier
        per row, with the A–I section headers. Suppliers are matched on legal
        name and updated in place, so re-importing an updated sheet is safe.
      </p>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <ImportForm />
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        <h2 className="font-medium text-slate-900">Expected layout</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Row 1: section labels (A. Identity, B. Key contacts, …).</li>
          <li>Row 2: field headers (Manufacturer (legal name), Country, …).</li>
          <li>Row 3+: one supplier per row.</li>
        </ul>
        <p className="mt-2 text-slate-500">
          Regulatory / technical / commercial / ethics / attachment sections are
          stored as structured JSON on each supplier; the B section becomes
          contacts. Files with Excel Tables are supported.
        </p>
      </div>
    </div>
  );
}
