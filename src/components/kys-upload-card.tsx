"use client";

import { useState, useTransition } from "react";
import { uploadDocument, type UploadResult } from "@/app/dashboard/upload/actions";

/**
 * The home page's primary "Add KYS form" action: upload -> Storage -> a
 * kys_extraction job is queued automatically. Reuses the same uploadDocument
 * server action as the dedicated Upload page.
 */
export function KysUploadCard() {
  const [result, setResult] = useState<UploadResult | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setResult(null);
    formData.set("kind", "kys");
    startTransition(async () => {
      setResult(await uploadDocument(formData));
    });
  }

  return (
    <form
      action={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h2 className="font-medium text-slate-900">Add a KYS form</h2>
      <p className="mt-1 text-sm text-slate-500">
        Upload → AI reads it → the supplier record is filed automatically.
        Check the Job queue below to watch it happen.
      </p>

      <input
        type="file"
        name="file"
        accept=".docx,.pdf"
        required
        className="mt-4 block w-full text-sm text-slate-600 file:mr-4 file:rounded-md file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-blue-700"
      />

      <button
        type="submit"
        disabled={isPending}
        className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {isPending ? "Uploading…" : "Upload & queue for AI"}
      </button>

      {result?.ok && (
        <p className="mt-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">
          Uploaded — queued for extraction. Watch it on the{" "}
          <a href="/dashboard/jobs" className="underline">
            Job queue
          </a>
          .
        </p>
      )}
      {result && !result.ok && (
        <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {result.error}
        </p>
      )}
    </form>
  );
}
