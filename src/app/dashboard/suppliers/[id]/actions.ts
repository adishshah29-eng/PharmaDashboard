"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import { enqueueJob } from "@/lib/jobs";
import { parseOfferedProducts } from "@/lib/xlsx";

export type ProductUploadResult =
  | { ok: true; inserted: number }
  | { ok: false; error: string };

/**
 * Upload a supplier's product/quotation .xlsx, parse it into offered products,
 * store them, and enqueue a product_matching job for the supplier.
 */
export async function uploadProductList(
  supplierId: string,
  formData: FormData,
): Promise<ProductUploadResult> {
  if (!(await isAdmin())) return { ok: false, error: "Admin only." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Please choose a file." };
  }
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return { ok: false, error: "Expected an .xlsx file." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const buffer = Buffer.from(await file.arrayBuffer());

  // Store the source file.
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${user.id}/${Date.now()}-${safeName}`;
  const { error: uploadError } = await supabase.storage
    .from("product-lists")
    .upload(path, file, {
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  if (uploadError) return { ok: false, error: uploadError.message };

  // Parse rows.
  let parsed;
  try {
    parsed = await parseOfferedProducts(buffer);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Could not parse the spreadsheet.",
    };
  }
  if (parsed.length === 0) {
    return { ok: false, error: "No product rows found in the spreadsheet." };
  }

  const { error: insertError } = await supabase
    .from("supplier_offered_products")
    .insert(
      parsed.map((p) => ({
        ...p,
        supplier_id: supplierId,
        source_file_path: path,
      })),
    );
  if (insertError) return { ok: false, error: insertError.message };

  await enqueueJob(supabase, "product_matching", { supplier_id: supplierId });

  revalidatePath(`/dashboard/suppliers/${supplierId}`);
  return { ok: true, inserted: parsed.length };
}

/** Re-run matching for a supplier (e.g. after the priority list changed). */
export async function rematch(supplierId: string): Promise<{ error?: string }> {
  if (!(await isAdmin())) return { error: "Admin only." };
  const supabase = await createClient();
  await enqueueJob(supabase, "product_matching", { supplier_id: supplierId });
  revalidatePath("/dashboard/jobs");
  return {};
}

/** Add a follow-up note to the supplier's actions log. */
export async function addNote(
  supplierId: string,
  formData: FormData,
): Promise<{ error?: string }> {
  const note = String(formData.get("note") ?? "").trim();
  if (!note) return { error: "Note is empty." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  // Team members can add notes (RLS: admin write). Viewers are blocked by RLS.
  const { error } = await supabase.from("actions_log").insert({
    supplier_id: supplierId,
    note,
    created_by: user.id,
  });
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/suppliers/${supplierId}`);
  return {};
}
