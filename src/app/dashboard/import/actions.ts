"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import { parseKysDatabase } from "@/lib/kys-import";
import { diffSupplier } from "@/lib/supplier-diff";
import type { Supplier } from "@/lib/types";

export type ImportResult =
  | { ok: true; inserted: number; updated: number }
  | { ok: false; error: string };

/**
 * Bulk-import an already-structured KYS Database .xlsx directly into suppliers
 * (+ contacts). No Gemini — the data is already tabular. Matches existing
 * suppliers on legal_name (case-insensitive) and updates in place.
 */
export async function importKysDatabase(
  formData: FormData,
): Promise<ImportResult> {
  if (!(await isAdmin())) return { ok: false, error: "Admin only." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Please choose an .xlsx file." };
  }
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return { ok: false, error: "Expected an .xlsx file." };
  }

  const supabase = await createClient();

  let parsed;
  try {
    parsed = parseKysDatabase(Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Parse failed." };
  }
  if (parsed.length === 0) {
    return { ok: false, error: "No supplier rows found." };
  }

  let inserted = 0;
  let updated = 0;

  for (const { supplier, contacts } of parsed) {
    const legalName = String(supplier.legal_name ?? "").trim();
    if (!legalName) continue;

    const row: Record<string, unknown> = {
      ...supplier,
      source_file_path: file.name,
      raw_extraction: supplier,
      updated_at: new Date().toISOString(),
    };

    const { data: existing } = await supabase
      .from("suppliers")
      .select("*")
      .ilike("legal_name", legalName)
      .maybeSingle();

    let supplierId: string;
    if (existing) {
      const JSONB_GROUPS = ["regulatory", "technical", "commercial", "ethics", "attachments"];
      for (const g of JSONB_GROUPS) {
        if (row[g] && typeof row[g] === "object") {
          const existingGroup = existing[g as keyof typeof existing];
          row[g] = { ...(typeof existingGroup === "object" && existingGroup !== null ? existingGroup : {}), ...(row[g] as object) };
        }
      }

      const changes = diffSupplier(
        existing as Supplier,
        row as unknown as Supplier
      );
      if (Object.keys(changes).length > 0) {
        await supabase.from("supplier_status_history").insert({
          supplier_id: existing.id,
          status: (row.status as string | undefined) ?? existing.status,
          changed_fields: changes,
          source_file_path: file.name,
        });
      }
      await supabase.from("suppliers").update(row).eq("id", existing.id);
      supplierId = existing.id;
      await supabase.from("supplier_contacts").delete().eq("supplier_id", supplierId);
      updated += 1;
    } else {
      const { data: ins, error } = await supabase
        .from("suppliers")
        .insert(row)
        .select("id")
        .single();
      if (error || !ins) {
        return { ok: false, error: `Insert failed for "${legalName}": ${error?.message}` };
      }
      supplierId = ins.id;
      inserted += 1;
    }

    if (contacts.length > 0) {
      await supabase.from("supplier_contacts").insert(
        contacts.map((c) => ({
          supplier_id: supplierId,
          role: c.role,
          name: c.name,
          email: c.email,
        })),
      );
    }
  }

  revalidatePath("/dashboard/suppliers");
  return { ok: true, inserted, updated };
}
