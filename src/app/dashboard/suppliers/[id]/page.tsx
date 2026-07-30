import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Supplier, SupplierContact } from "@/lib/types";

export const dynamic = "force-dynamic";

function Field({ label, value }: { label: string; value: unknown }) {
  const display =
    value === null || value === undefined || value === ""
      ? "—"
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm text-slate-800">{display}</dd>
    </div>
  );
}

export default async function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: supplier } = await supabase
    .from("suppliers")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!supplier) notFound();
  const s = supplier as Supplier;

  const { data: contacts } = await supabase
    .from("supplier_contacts")
    .select("*")
    .eq("supplier_id", id);

  const { data: history } = await supabase
    .from("supplier_status_history")
    .select("*")
    .eq("supplier_id", id)
    .order("created_at", { ascending: false });

  return (
    <div>
      <Link
        href="/dashboard/suppliers"
        className="text-sm text-slate-500 hover:text-slate-900"
      >
        ← Suppliers
      </Link>
      <h1 className="mt-2 text-2xl font-semibold text-slate-900">
        {s.legal_name}
      </h1>
      {s.status && (
        <span className="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
          {s.status.replace(/_/g, " ")}
        </span>
      )}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-medium text-slate-900">Profile</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Country" value={s.country} />
          <Field label="Evaluator" value={s.evaluator} />
          <Field label="Evaluated at" value={s.evaluated_at} />
          <Field label="Year incorporated" value={s.year_incorporated} />
          <Field label="Website" value={s.website} />
          <Field label="Parent company" value={s.parent_company} />
          <Field label="Manufacturing type" value={s.manufacturing_type} />
          <Field label="Facilities" value={s.facilities_cities} />
          <Field label="Export countries" value={s.export_countries} />
          <Field label="Turnover (global)" value={s.turnover_global} />
          <Field label="Turnover (export)" value={s.turnover_export} />
          <Field label="Registered address" value={s.registered_address} />
        </dl>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-medium text-slate-900">Assessment</h2>
          <dl className="mt-4 space-y-4">
            <Field label="Red flags" value={s.red_flags} />
            <Field label="Outstanding info" value={s.outstanding_info} />
            <Field
              label="Preliminary recommendation"
              value={s.preliminary_recommendation}
            />
            <Field label="Regulatory" value={s.regulatory} />
            <Field label="Technical" value={s.technical} />
            <Field label="Commercial" value={s.commercial} />
            <Field label="Ethics" value={s.ethics} />
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-medium text-slate-900">Contacts</h2>
          <ul className="mt-4 space-y-3">
            {((contacts as SupplierContact[] | null) ?? []).map((c) => (
              <li key={c.id} className="text-sm">
                <span className="font-medium text-slate-800">
                  {c.name ?? "—"}
                </span>{" "}
                <span className="text-slate-500">
                  {c.title ? `· ${c.title}` : ""} {c.role ? `(${c.role})` : ""}
                </span>
                <div className="text-slate-500">
                  {c.email ?? ""} {c.phone ? `· ${c.phone}` : ""}
                </div>
              </li>
            ))}
            {(!contacts || contacts.length === 0) && (
              <li className="text-sm text-slate-400">No contacts extracted.</li>
            )}
          </ul>

          <h2 className="mt-6 font-medium text-slate-900">Change history</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {(history ?? []).map((h: { id: string; created_at: string; changed_fields: Record<string, unknown> | null }) => (
              <li key={h.id} className="rounded-md bg-slate-50 px-3 py-2">
                <div className="text-xs text-slate-400">
                  {new Date(h.created_at).toLocaleString()}
                </div>
                <div className="text-slate-600">
                  {h.changed_fields
                    ? Object.keys(h.changed_fields).join(", ")
                    : "updated"}
                </div>
              </li>
            ))}
            {(!history || history.length === 0) && (
              <li className="text-slate-400">No prior versions.</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
