"use client";

import { useState, useTransition } from "react";
import { importKysDatabase, type ImportResult } from "./actions";

export function ImportForm() {
  const [result, setResult] = useState<ImportResult | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(formData: FormData) {
    setResult(null);
    startTransition(async () => {
      setResult(await importKysDatabase(formData));
    });
  }

  return (
    <form action={submit} className="space-y-4">
      <input
        type="file"
        name="file"
        accept=".xlsx"
        required
        className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-md file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-slate-800"
      />
      <button
        type="submit"
        disabled={isPending}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {isPending ? "Importing…" : "Import suppliers"}
      </button>

      {result?.ok && (
        <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">
          Done — {result.inserted} added, {result.updated} updated.{" "}
          <a href="/dashboard/suppliers" className="underline">
            View suppliers
          </a>
        </p>
      )}
      {result && !result.ok && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {result.error}
        </p>
      )}
    </form>
  );
}
