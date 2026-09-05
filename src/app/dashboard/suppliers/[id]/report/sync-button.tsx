"use client";

import { useState, useTransition } from "react";
import { syncPriorityProspects } from "../actions";

export function SyncButton({ supplierId }: { supplierId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run() {
    setMsg(null);
    startTransition(async () => {
      const result = await syncPriorityProspects(supplierId);
      setMsg(
        result.error ??
          `Synced ${result.updated ?? 0} priority product${result.updated === 1 ? "" : "s"}.`,
      );
    });
  }

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={run}
        disabled={isPending}
        className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {isPending ? "Syncing…" : "Sync to priority list"}
      </button>
      {msg && <span className="text-sm text-slate-500">{msg}</span>}
    </div>
  );
}
