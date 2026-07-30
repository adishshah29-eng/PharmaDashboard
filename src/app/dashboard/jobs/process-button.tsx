"use client";

import { useState, useTransition } from "react";
import { processNow } from "./actions";

export function ProcessButton() {
  const [msg, setMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run() {
    setMsg(null);
    startTransition(async () => {
      const result = await processNow();
      if (result.error) setMsg(result.error);
      else setMsg(`Processed ${result.processed ?? 0} job(s).`);
    });
  }

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={run}
        disabled={isPending}
        className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {isPending ? "Processing…" : "Process pending"}
      </button>
      {msg && <span className="text-sm text-slate-600">{msg}</span>}
    </div>
  );
}
