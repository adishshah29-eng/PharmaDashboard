"use client";

import { useState, useTransition } from "react";
import { uploadProductList } from "./actions";

export function ProductUpload({ supplierId }: { supplierId: string }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setMsg(null);
    startTransition(async () => {
      const result = await uploadProductList(supplierId, formData);
      if (result.ok) {
        setMsg({
          ok: true,
          text: `Imported ${result.inserted} products. Matching job queued — run it from the Jobs page.`,
        });
      } else {
        setMsg({ ok: false, text: result.error });
      }
    });
  }

  return (
    <form action={handleSubmit} className="space-y-3">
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
        {isPending ? "Importing…" : "Import product list"}
      </button>
      {msg && (
        <p
          className={`rounded-md px-3 py-2 text-sm ${
            msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
          }`}
        >
          {msg.text}
        </p>
      )}
    </form>
  );
}
