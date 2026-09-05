"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import { enqueueJob } from "@/lib/jobs";

/** Enqueue an AI scorecard-scoring job for this supplier. */
export async function generateScorecard(supplierId: string): Promise<{ error?: string }> {
  if (!(await isAdmin())) return { error: "Admin only." };
  const supabase = await createClient();
  await enqueueJob(supabase, "scorecard_scoring", { supplier_id: supplierId });
  revalidatePath(`/dashboard/suppliers/${supplierId}/scorecard`);
  return {};
}

/** Save (or clear) the human-reviewed final score + remarks for one category. */
export async function saveScorecardScore(
  supplierId: string,
  categoryId: string,
  score: number | null,
  remarks: string,
): Promise<{ error?: string }> {
  if (!(await isAdmin())) return { error: "Admin only." };
  if (score !== null && (score < 0 || score > 5)) {
    return { error: "Score must be between 0 and 5." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const { error } = await supabase.from("supplier_scorecard_scores").upsert(
    {
      supplier_id: supplierId,
      category_id: categoryId,
      score,
      remarks: remarks.trim() || null,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "supplier_id,category_id" },
  );
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/suppliers/${supplierId}/scorecard`);
  return {};
}
