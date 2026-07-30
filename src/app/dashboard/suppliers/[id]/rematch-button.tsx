"use client";

import { useState, useTransition } from "react";
import { rematch } from "./actions";

export function RematchButton({ supplierId }: { supplierId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run() {
    setMsg(null);
    startTransition(async () => {
      const result = await rematch(supplierId);
      setMsg(result.error ?? "Matching job queued — run it from the Jobs page.");
    });
  }

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={run}
        disabled={isPending}
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
      >
        {isPending ? "Queuing…" : "Re-match"}
      </button>
      {msg && <span className="text-sm text-slate-500">{msg}</span>}
    </div>
  );
}
