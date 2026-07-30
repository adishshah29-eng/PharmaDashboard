"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/auth";
import { processPendingJobs } from "@/lib/jobs";

/**
 * Manually drain the job queue. Admin-only. In production the
 * /api/cron/process-jobs route handles this on a schedule; this button is for
 * dev / on-demand processing.
 */
export async function processNow(): Promise<{ processed?: number; error?: string }> {
  if (!(await isAdmin())) {
    return { error: "Admin only." };
  }
  try {
    const { processed } = await processPendingJobs();
    revalidatePath("/dashboard/jobs");
    revalidatePath("/dashboard/suppliers");
    return { processed };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Processing failed." };
  }
}
