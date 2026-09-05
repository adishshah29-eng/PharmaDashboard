import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";
import { docxToText } from "@/lib/docx";
import { pdfToText } from "@/lib/pdf";
import { extractKys } from "@/lib/gemini/kys";
import { matchSupplierProducts } from "@/lib/gemini/matching";
import { scoreSupplierCategories, MODEL_SCORECARD } from "@/lib/gemini/scorecard";
import type { JobType, GeminiJob, Supplier } from "@/lib/types";
import { diffSupplier } from "@/lib/supplier-diff";
import { fitPercentToScore, portfolioFitPercent } from "@/lib/portfolio-fit";

const MAX_ATTEMPTS = 5;

type AdminClient = SupabaseClient;

/**
 * Enqueue a job. Uses the caller's (RLS-scoped) client — only admins can
 * write to gemini_jobs, matching the "admin write" policy.
 */
export async function enqueueJob(
  client: SupabaseClient,
  jobType: JobType,
  inputRef: Record<string, unknown>,
): Promise<void> {
  await client
    .from("gemini_jobs")
    .insert({ job_type: jobType, status: "pending", input_ref: inputRef });
}



async function downloadFile(
  admin: AdminClient,
  bucket: string,
  path: string,
): Promise<Buffer> {
  const { data, error } = await admin.storage.from(bucket).download(path);
  if (error || !data) throw new Error(`download failed: ${error?.message}`);
  return Buffer.from(await data.arrayBuffer());
}

async function processKysExtraction(
  admin: AdminClient,
  job: GeminiJob,
): Promise<Record<string, unknown>> {
  const ref = job.input_ref as { bucket: string; path: string };
  const buffer = await downloadFile(admin, ref.bucket, ref.path);
  const text = ref.path.toLowerCase().endsWith(".pdf")
    ? await pdfToText(buffer)
    : await docxToText(buffer);
  const data = await extractKys(text);

  const { contacts, ...scalar } = data;
  const supplierRow: Record<string, unknown> = {
    ...scalar,
    source_file_path: ref.path,
    raw_extraction: data as unknown as Record<string, unknown>,
    updated_at: new Date().toISOString(),
  };

  // Match existing supplier on legal_name (case-insensitive exact).
  const { data: existing } = await admin
    .from("suppliers")
    .select("*")
    .ilike("legal_name", data.legal_name)
    .maybeSingle();

  let supplierId: string;

  if (existing) {
    const changes = diffSupplier(
      existing as Supplier,
      supplierRow as unknown as Supplier,
    );
    if (Object.keys(changes).length > 0) {
      await admin.from("supplier_status_history").insert({
        supplier_id: existing.id,
        status: supplierRow.status ?? existing.status,
        changed_fields: changes,
        source_file_path: ref.path,
      });
    }
    await admin.from("suppliers").update(supplierRow).eq("id", existing.id);
    supplierId = existing.id;
    // Replace contacts.
    await admin.from("supplier_contacts").delete().eq("supplier_id", supplierId);
  } else {
    const { data: inserted, error } = await admin
      .from("suppliers")
      .insert(supplierRow)
      .select("id")
      .single();
    if (error || !inserted) throw new Error(`insert supplier failed: ${error?.message}`);
    supplierId = inserted.id;
  }

  if (contacts && contacts.length > 0) {
    await admin.from("supplier_contacts").insert(
      contacts.map((c) => ({ ...c, supplier_id: supplierId })),
    );
  }

  return { supplier_id: supplierId, legal_name: data.legal_name };
}

async function processScorecardScoring(
  admin: AdminClient,
  job: GeminiJob,
): Promise<Record<string, unknown>> {
  const ref = job.input_ref as { supplier_id: string };
  const supplierId = ref.supplier_id;

  const [{ data: supplier }, { data: categories }] = await Promise.all([
    admin.from("suppliers").select("*").eq("id", supplierId).single(),
    admin.from("scorecard_categories").select("id, key"),
  ]);
  if (!supplier) throw new Error(`supplier not found: ${supplierId}`);

  const categoryByKey = new Map(
    ((categories as { id: string; key: string }[] | null) ?? []).map((c) => [c.key, c.id]),
  );

  const aiScores = await scoreSupplierCategories(supplier as Supplier);

  const rows = aiScores
    .filter((s) => categoryByKey.has(s.category_key))
    .map((s) => ({
      supplier_id: supplierId,
      category_id: categoryByKey.get(s.category_key)!,
      ai_suggested_score: s.score,
      ai_reasoning: s.reasoning,
      updated_at: new Date().toISOString(),
    }));

  // Product Portfolio Fit is computed from match data, not asked of Gemini.
  const portfolioFitCategoryId = categoryByKey.get("product_portfolio_fit");
  if (portfolioFitCategoryId) {
    const [{ count: fullMatches }, { count: totalPriority }] = await Promise.all([
      admin
        .from("matches")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", supplierId)
        .eq("match_type", "full"),
      admin.from("priority_products").select("id", { count: "exact", head: true }),
    ]);
    const fitPercent = portfolioFitPercent(fullMatches ?? 0, totalPriority ?? 0);
    rows.push({
      supplier_id: supplierId,
      category_id: portfolioFitCategoryId,
      ai_suggested_score: fitPercentToScore(fitPercent),
      ai_reasoning: `Portfolio fit ${fitPercent.toFixed(1)}% (${fullMatches ?? 0} full match(es) / ${totalPriority ?? 0} priority products).`,
      updated_at: new Date().toISOString(),
    });
  }

  if (rows.length > 0) {
    await admin
      .from("supplier_scorecard_scores")
      .upsert(rows, { onConflict: "supplier_id,category_id" });
  }

  return { supplier_id: supplierId, categories_scored: rows.length, model: MODEL_SCORECARD };
}

/**
 * Process a single job. Dispatches by type; on failure retries up to
 * MAX_ATTEMPTS (job goes back to 'pending'), then marks 'failed'.
 */
export async function processJob(admin: AdminClient, job: GeminiJob): Promise<void> {
  // Job is assumed to be atomically claimed (status='processing') by the caller.

  try {
    let output: Record<string, unknown>;
    if (job.job_type === "kys_extraction") {
      output = await processKysExtraction(admin, job);
    } else if (job.job_type === "product_matching") {
      output = await matchSupplierProducts(admin, job);
    } else if (job.job_type === "scorecard_scoring") {
      output = await processScorecardScoring(admin, job);
    } else {
      throw new Error(`unknown job_type: ${job.job_type}`);
    }

    await admin
      .from("gemini_jobs")
      .update({
        status: "done",
        output,
        error: null,
        processed_at: new Date().toISOString(),
      })
      .eq("id", job.id);
  } catch (e) {
    const attempts = (job.attempts ?? 0) + 1;
    const message = e instanceof Error ? e.message : String(e);
    // Under the attempt cap the job returns to 'pending' for automatic retry
    // on the next queue drain; at the cap it's flagged 'failed' for manual look.
    const status = attempts >= MAX_ATTEMPTS ? "failed" : "pending";
    await admin
      .from("gemini_jobs")
      .update({ status, attempts, error: message })
      .eq("id", job.id);
  }
}

/**
 * Process pending jobs one at a time with a small delay between Gemini calls,
 * staying well under the free-tier ~15 req/min ceiling.
 */
export async function processPendingJobs(limit = 5): Promise<{ processed: number }> {
  const admin = createAdminClient();
  const { data: jobs } = await admin
    .from("gemini_jobs")
    .select("id")
    .eq("status", "pending")
    .lt("attempts", MAX_ATTEMPTS)
    .order("created_at", { ascending: true })
    .limit(limit);

  const pendingIds = (jobs as { id: string }[] | null) ?? [];
  let processed = 0;
  for (const { id } of pendingIds) {
    // Atomic claim: only claim if it is still 'pending'
    const { data: claimedJob } = await admin
      .from("gemini_jobs")
      .update({ status: "processing" })
      .eq("id", id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();

    if (!claimedJob) {
      continue; // Someone else claimed this job, skip it
    }

    await processJob(admin, claimedJob as GeminiJob);
    processed += 1;
    // Space out calls (~6s) to respect free-tier rate limits.
    if (processed < pendingIds.length) {
      await new Promise((r) => setTimeout(r, 6000));
    }
  }
  return { processed };
}
