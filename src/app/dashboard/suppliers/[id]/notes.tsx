"use client";

import { useRef, useState, useTransition } from "react";
import { addNote } from "./actions";

export function AddNoteForm({ supplierId }: { supplierId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await addNote(supplierId, formData);
      if (result.error) setError(result.error);
      else formRef.current?.reset();
    });
  }

  return (
    <form ref={formRef} action={submit} className="flex gap-2">
      <input
        name="note"
        placeholder="Add a follow-up note…"
        className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
      />
      <button
        type="submit"
        disabled={isPending}
        className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {isPending ? "…" : "Add"}
      </button>
      {error && <span className="self-center text-sm text-red-600">{error}</span>}
    </form>
  );
}
