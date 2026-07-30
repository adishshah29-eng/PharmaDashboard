import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";
import { docxToText } from "@/lib/docx";
import { extractKys } from "@/lib/gemini/kys";
import { matchSupplierProducts } from "@/lib/gemini/matching";
import type { JobType, GeminiJob, Supplier } from "@/lib/types";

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

/** Fields we track for status-history diffs when a KYS is re-uploaded. */
const DIFF_FIELDS: (keyof Supplier)[] = [
  "country",
  "status",
  "evaluator",
  "year_incorporated",
  "website",
  "registered_address",
  "parent_company",
  "product_categories",
  "manufacturing_type",
  "facilities_cities",
  "export_countries",
  "turnover_global",
  "turnover_export",
  "turnover_domestic",
  "red_flags",
  "outstanding_info",
  "preliminary_recommendation",
];

function diffSupplier(
  prev: Partial<Supplier>,
  next: Partial<Supplier>,
): Record<string, { from: unknown; to: unknown }> {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of DIFF_FIELDS) {
    if ((prev[field] ?? null) !== (next[field] ?? null)) {
      changes[field] = { from: prev[field] ?? null, to: next[field] ?? null };
    }
  }
  return changes;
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
  const text = await docxToText(buffer);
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

/**
 * Process a single job. Dispatches by type; on failure retries up to
 * MAX_ATTEMPTS (job goes back to 'pending'), then marks 'failed'.
 */
export async function processJob(admin: AdminClient, job: GeminiJob): Promise<void> {
  await admin
    .from("gemini_jobs")
    .update({ status: "processing" })
    .eq("id", job.id);

  try {
    let output: Record<string, unknown>;
    if (job.job_type === "kys_extraction") {
      output = await processKysExtraction(admin, job);
    } else if (job.job_type === "product_matching") {
      output = await matchSupplierProducts(admin, job);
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
    const isRateLimit = /429|rate|quota/i.test(message);
    // On rate-limit or transient error under the cap: back to pending for retry.
    const status =
      attempts < MAX_ATTEMPTS && (isRateLimit || true) ? "pending" : "failed";
    await admin
      .from("gemini_jobs")
      .update({
        status: attempts >= MAX_ATTEMPTS ? "failed" : status,
        attempts,
        error: message,
      })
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
    .select("*")
    .eq("status", "pending")
    .lt("attempts", MAX_ATTEMPTS)
    .order("created_at", { ascending: true })
    .limit(limit);

  const pending = (jobs as GeminiJob[] | null) ?? [];
  let processed = 0;
  for (const job of pending) {
    await processJob(admin, job);
    processed += 1;
    // Space out calls (~6s) to respect free-tier rate limits.
    if (processed < pending.length) {
      await new Promise((r) => setTimeout(r, 6000));
    }
  }
  return { processed };
}
