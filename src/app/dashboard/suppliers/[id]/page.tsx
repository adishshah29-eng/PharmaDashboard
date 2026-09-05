import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import type { Supplier, SupplierContact, SupplierOfferedProduct } from "@/lib/types";
import { ProductUpload } from "./product-upload";
import { AddNoteForm } from "./notes";
import { RematchButton } from "./rematch-button";
import { ExportButton } from "@/components/export-button";
import { DATASETS } from "@/lib/export/query";

const STATUS_STYLE: Record<string, string> = {
  prospect: "bg-slate-100 text-slate-600",
  in_negotiation: "bg-amber-100 text-amber-700",
  active: "bg-emerald-100 text-emerald-700",
  under_review: "bg-blue-100 text-blue-700",
};

interface MatchViewRow {
  id: string;
  product_name: string | null;
  molecule: string | null;
  priority_tier: string | null;
  match_type: string | null;
  confidence: string | null;
  ai_reasoning: string | null;
}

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

  const { data: offered } = await supabase
    .from("supplier_offered_products")
    .select("*")
    .eq("supplier_id", id)
    .order("product_name", { ascending: true });

  const { data: matches } = await supabase
    .from("match_export_view")
    .select("id, product_name, molecule, priority_tier, match_type, confidence, ai_reasoning")
    .eq("supplier_id", id);

  const { data: notes } = await supabase
    .from("actions_log")
    .select("id, note, created_at")
    .eq("supplier_id", id)
    .order("created_at", { ascending: false });

  const offeredList = (offered as SupplierOfferedProduct[] | null) ?? [];
  const matchList = (matches as MatchViewRow[] | null) ?? [];
  const fullMatches = matchList.filter((m) => m.match_type === "full");
  const partialMatches = matchList.filter(
    (m) => m.match_type === "partial_component",
  );
  const admin = await isAdmin();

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
        <span
          className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-medium ${
            STATUS_STYLE[s.status] ?? "bg-slate-100 text-slate-600"
          }`}
        >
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

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-medium text-slate-900">Match results</h2>
            <p className="mt-1 text-sm text-slate-500">
              Auto-generated from the priority list. Uncovered priority products
              are shown in the cross-supplier coverage view.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href={`/dashboard/suppliers/${s.id}/scorecard`}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
            >
              Score card
            </Link>
            <Link
              href={`/dashboard/suppliers/${s.id}/report`}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
            >
              Match report
            </Link>
            {admin && <RematchButton supplierId={s.id} />}
          </div>
        </div>

        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          <MatchList title={`Full matches (${fullMatches.length})`} rows={fullMatches} />
          <MatchList
            title={`Partial-component (${partialMatches.length})`}
            rows={partialMatches}
          />
        </div>
        {matchList.length === 0 && (
          <p className="mt-4 text-sm text-slate-400">
            No matches yet. Import a product list, then process the job queue.
          </p>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between">
          <h2 className="font-medium text-slate-900">
            Offered products ({offeredList.length})
          </h2>
          <ExportButton 
            filters={{ dataset: "offered_products", where: { supplier_id: s.id } }} 
            availableColumns={DATASETS.offered_products.columns}
          />
        </div>
        {admin && (
          <div className="mt-4">
            <ProductUpload supplierId={s.id} />
          </div>
        )}
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {["product", "form", "composition", "reference", "moq"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left font-medium text-slate-600">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {offeredList.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2 text-slate-800">{p.product_name ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-600">{p.pharma_form ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-600">{p.composition ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-600">{p.reference_product ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-600">{p.moq ?? "—"}</td>
                </tr>
              ))}
              {offeredList.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                    No product list imported yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-medium text-slate-900">Follow-up notes</h2>
        <div className="mt-4">
          <AddNoteForm supplierId={s.id} />
        </div>
        <ul className="mt-4 space-y-2">
          {((notes as { id: string; note: string; created_at: string }[] | null) ?? []).map(
            (n) => (
              <li key={n.id} className="rounded-md bg-slate-50 px-3 py-2 text-sm">
                <div className="text-xs text-slate-400">
                  {new Date(n.created_at).toLocaleString()}
                </div>
                <div className="text-slate-700">{n.note}</div>
              </li>
            ),
          )}
          {(!notes || notes.length === 0) && (
            <li className="text-sm text-slate-400">No notes yet.</li>
          )}
        </ul>
      </section>
    </div>
  );
}

function MatchList({ title, rows }: { title: string; rows: MatchViewRow[] }) {
  return (
    <div>
      <h3 className="text-sm font-medium text-slate-700">{title}</h3>
      <ul className="mt-2 space-y-2">
        {rows.map((m) => (
          <li key={m.id} className="rounded-md border border-slate-100 p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-800">
                {m.product_name ?? "—"}
              </span>
              {m.confidence && (
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                  {m.confidence}
                </span>
              )}
            </div>
            {m.ai_reasoning && (
              <p className="mt-1 text-xs text-slate-500">{m.ai_reasoning}</p>
            )}
          </li>
        ))}
        {rows.length === 0 && (
          <li className="text-sm text-slate-400">None.</li>
        )}
      </ul>
    </div>
  );
}
