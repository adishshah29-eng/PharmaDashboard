"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import { parsePriorityProductsMultiSheet } from "@/lib/xlsx";

export async function addPriorityProduct(
  formData: FormData,
): Promise<{ error?: string }> {
  if (!(await isAdmin())) return { error: "Admin only." };

  const product_name = String(formData.get("product_name") ?? "").trim();
  if (!product_name) return { error: "Product name is required." };

  const tier = String(formData.get("priority_tier") ?? "");
  const supabase = await createClient();
  const molecule = String(formData.get("molecule") ?? "").trim() || null;
  const strength = String(formData.get("strength") ?? "").trim() || null;
  const form = String(formData.get("form") ?? "").trim() || null;
  const priority_tier = ["high", "medium", "low"].includes(tier) ? tier : null;

  // De-dup check
  const { data: existing } = await supabase
    .from("priority_products")
    .select("id")
    .ilike("product_name", product_name)
    .filter("molecule", molecule ? "eq" : "is", molecule)
    .filter("strength", strength ? "eq" : "is", strength)
    .filter("form", form ? "eq" : "is", form)
    .maybeSingle();

  if (existing) {
    return { error: "Product already exists in priority list." };
  }

  const { error } = await supabase.from("priority_products").insert({
    product_name,
    molecule,
    strength,
    form,
    priority_tier,
  });
  if (error) return { error: error.message };

  revalidatePath("/dashboard/priority");
  return {};
}

export async function importPriorityProducts(
  formData: FormData,
): Promise<{ inserted?: number; error?: string }> {
  if (!(await isAdmin())) return { error: "Admin only." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Please choose an .xlsx file." };
  }
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return { error: "Expected an .xlsx file." };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let parsed;
  try {
    parsed = await parsePriorityProductsMultiSheet(buffer);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Parse failed." };
  }
  if (parsed.length === 0) return { error: "No rows found." };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("priority_products").select("product_name, molecule, strength, form");
  
  const existingSet = new Set(
    (existing ?? []).map(
      (p) =>
        `${p.product_name}|${p.molecule || ""}|${p.strength || ""}|${p.form || ""}`.toLowerCase()
    )
  );

  const newProducts = parsed.filter(
    (p) =>
      !existingSet.has(
        `${p.product_name}|${p.molecule || ""}|${p.strength || ""}|${p.form || ""}`.toLowerCase()
      )
  );

  if (newProducts.length === 0) {
    return { inserted: 0, error: "All products in the file already exist." };
  }

  const { error } = await supabase.from("priority_products").insert(newProducts);
  if (error) return { error: error.message };

  revalidatePath("/dashboard/priority");
  return { inserted: newProducts.length };
}
