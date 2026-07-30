"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import { parsePriorityProducts } from "@/lib/xlsx";

export async function addPriorityProduct(
  formData: FormData,
): Promise<{ error?: string }> {
  if (!(await isAdmin())) return { error: "Admin only." };

  const product_name = String(formData.get("product_name") ?? "").trim();
  if (!product_name) return { error: "Product name is required." };

  const tier = String(formData.get("priority_tier") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.from("priority_products").insert({
    product_name,
    molecule: String(formData.get("molecule") ?? "").trim() || null,
    strength: String(formData.get("strength") ?? "").trim() || null,
    form: String(formData.get("form") ?? "").trim() || null,
    priority_tier: ["high", "medium", "low"].includes(tier) ? tier : null,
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
    parsed = await parsePriorityProducts(buffer);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Parse failed." };
  }
  if (parsed.length === 0) return { error: "No rows found." };

  const supabase = await createClient();
  const { error } = await supabase.from("priority_products").insert(parsed);
  if (error) return { error: error.message };

  revalidatePath("/dashboard/priority");
  return { inserted: parsed.length };
}
