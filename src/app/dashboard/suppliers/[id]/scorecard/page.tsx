import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import type { ScorecardCategory, Supplier, SupplierScorecardScore } from "@/lib/types";
import { ScorecardForm, type ScorecardRowData } from "./scorecard-form";

export const dynamic = "force-dynamic";

export default async function ScorecardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: supplier } = await supabase
    .from("suppliers")
    .select("id, legal_name")
    .eq("id", id)
    .maybeSingle();
  if (!supplier) notFound();
  const s = supplier as Pick<Supplier, "id" | "legal_name">;

  const [{ data: categories }, { data: scores }] = await Promise.all([
    supabase
      .from("scorecard_categories")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase.from("supplier_scorecard_scores").select("*").eq("supplier_id", id),
  ]);

  const scoreByCategory = new Map(
    ((scores as SupplierScorecardScore[] | null) ?? []).map((sc) => [sc.category_id, sc]),
  );

  const rows: ScorecardRowData[] = ((categories as ScorecardCategory[] | null) ?? []).map(
    (c) => {
      const sc = scoreByCategory.get(c.id);
      return {
        categoryId: c.id,
        key: c.key,
        label: c.label,
        weight: c.weight,
        score: sc?.score ?? null,
        aiSuggestedScore: sc?.ai_suggested_score ?? null,
        aiReasoning: sc?.ai_reasoning ?? null,
        remarks: sc?.remarks ?? "",
      };
    },
  );

  const admin = await isAdmin();

  return (
    <div>
      <Link
        href={`/dashboard/suppliers/${id}`}
        className="text-sm text-slate-500 hover:text-slate-900"
      >
        ← {s.legal_name}
      </Link>
      <h1 className="mt-2 text-2xl font-semibold text-slate-900">Score card</h1>
      <p className="mt-1 text-sm text-slate-500">
        Weighted rubric across 9 categories. AI suggests a score from the KYS
        data for every category except Product Portfolio Fit, which is
        computed from actual match results — you review and set the final
        score.
      </p>

      <div className="mt-6">
        <ScorecardForm supplierId={id} initialRows={rows} canEdit={admin} />
      </div>
    </div>
  );
}
