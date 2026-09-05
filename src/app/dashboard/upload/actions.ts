"use server";

import { createClient } from "@/lib/supabase/server";
import { enqueueJob } from "@/lib/jobs";

export type UploadResult = { ok: true; path: string } | { ok: false; error: string };

const KIND_CONFIG = {
  kys: {
    bucket: "kys-documents",
    extensions: {
      ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ".pdf": "application/pdf",
    },
  },
  product_list: {
    bucket: "product-lists",
    extensions: {
      ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  },
} as const;

type Kind = keyof typeof KIND_CONFIG;

/**
 * Uploads a KYS .docx or product .xlsx to the matching Supabase Storage bucket.
 * Storage RLS restricts writes to authenticated team members (see migration).
 */
export async function uploadDocument(formData: FormData): Promise<UploadResult> {
  const kind = String(formData.get("kind") ?? "") as Kind;
  const file = formData.get("file");

  if (!(kind in KIND_CONFIG)) {
    return { ok: false, error: "Unknown document type." };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Please choose a file to upload." };
  }

  const config = KIND_CONFIG[kind];
  const lowerName = file.name.toLowerCase();
  const ext = Object.keys(config.extensions).find((e) => lowerName.endsWith(e)) as
    | keyof typeof config.extensions
    | undefined;
  if (!ext) {
    return {
      ok: false,
      error: `Expected one of: ${Object.keys(config.extensions).join(", ")}.`,
    };
  }
  const mime = config.extensions[ext];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not authenticated." };
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${user.id}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from(config.bucket)
    .upload(path, file, { contentType: mime, upsert: false });

  if (error) {
    return { ok: false, error: error.message };
  }

  // KYS forms get queued for Gemini extraction. Product lists are attached to
  // a supplier and queued for matching from the supplier detail view (Phase 3).
  if (kind === "kys") {
    await enqueueJob(supabase, "kys_extraction", {
      bucket: config.bucket,
      path,
    });
  }

  return { ok: true, path };
}
