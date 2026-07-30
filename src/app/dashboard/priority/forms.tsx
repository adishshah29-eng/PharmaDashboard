"use client";

import { useState, useTransition } from "react";
import { addPriorityProduct, importPriorityProducts } from "./actions";

export function AddPriorityForm() {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await addPriorityProduct(formData);
      if (result.error) setError(result.error);
    });
  }

  return (
    <form action={submit} className="flex flex-wrap items-end gap-2">
      <input
        name="product_name"
        placeholder="Product name *"
        required
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
      />
      <input
        name="molecule"
        placeholder="Molecule"
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
      />
      <input
        name="strength"
        placeholder="Strength"
        className="w-28 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
      />
      <input
        name="form"
        placeholder="Form"
        className="w-28 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
      />
      <select
        name="priority_tier"
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
      >
        <option value="">Tier…</option>
        <option value="high">High</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {isPending ? "Adding…" : "Add"}
      </button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </form>
  );
}

export function ImportPriorityForm() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(formData: FormData) {
    setMsg(null);
    startTransition(async () => {
      const result = await importPriorityProducts(formData);
      if (result.error) setMsg({ ok: false, text: result.error });
      else setMsg({ ok: true, text: `Imported ${result.inserted} products.` });
    });
  }

  return (
    <form action={submit} className="flex flex-wrap items-center gap-2">
      <input
        type="file"
        name="file"
        accept=".xlsx"
        required
        className="text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm hover:file:bg-slate-200"
      />
      <button
        type="submit"
        disabled={isPending}
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
      >
        {isPending ? "Importing…" : "Import .xlsx"}
      </button>
      {msg && (
        <span className={`text-sm ${msg.ok ? "text-green-600" : "text-red-600"}`}>
          {msg.text}
        </span>
      )}
    </form>
  );
}
