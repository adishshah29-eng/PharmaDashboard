"use client";

import { useState, useTransition } from "react";
import { uploadDocument, type UploadResult } from "./actions";

type Kind = "kys" | "product_list";

const CARDS: { kind: Kind; title: string; accept: string; hint: string }[] = [
  {
    kind: "kys",
    title: "KYS form",
    accept: ".docx",
    hint: "Supplier Know-Your-Supplier form (.docx).",
  },
  {
    kind: "product_list",
    title: "Product / quotation list",
    accept: ".xlsx",
    hint: "Supplier's offered products (.xlsx).",
  },
];

function UploadCard({ kind, title, accept, hint }: (typeof CARDS)[number]) {
  const [result, setResult] = useState<UploadResult | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setResult(null);
    formData.set("kind", kind);
    startTransition(async () => {
      setResult(await uploadDocument(formData));
    });
  }

  return (
    <form
      action={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h2 className="font-medium text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{hint}</p>

      <input
        type="file"
        name="file"
        accept={accept}
        required
        className="mt-4 block w-full text-sm text-slate-600 file:mr-4 file:rounded-md file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-slate-800"
      />

      <button
        type="submit"
        disabled={isPending}
        className="mt-4 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {isPending ? "Uploading…" : "Upload"}
      </button>

      {result?.ok && (
        <p className="mt-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">
          Uploaded to <code className="break-all">{result.path}</code>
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

export default function UploadPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Upload documents</h1>
      <p className="mt-1 text-sm text-slate-500">
        Files are stored in Supabase Storage. Extraction &amp; matching happen in
        later phases.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {CARDS.map((card) => (
          <UploadCard key={card.kind} {...card} />
        ))}
      </div>
    </div>
  );
}
