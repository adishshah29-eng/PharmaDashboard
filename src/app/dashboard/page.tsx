import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { KysUploadCard } from "@/components/kys-upload-card";

export const dynamic = "force-dynamic";

const COLORS = {
  blue: { chip: "bg-blue-100 text-blue-700", ring: "hover:border-blue-300" },
  violet: { chip: "bg-violet-100 text-violet-700", ring: "hover:border-violet-300" },
  teal: { chip: "bg-teal-100 text-teal-700", ring: "hover:border-teal-300" },
  amber: { chip: "bg-amber-100 text-amber-700", ring: "hover:border-amber-300" },
  rose: { chip: "bg-rose-100 text-rose-700", ring: "hover:border-rose-300" },
  emerald: { chip: "bg-emerald-100 text-emerald-700", ring: "hover:border-emerald-300" },
} as const;

const SECONDARY_CARDS: { href: string; title: string; desc: string; letter: string; color: keyof typeof COLORS }[] = [
  {
    href: "/dashboard/suppliers",
    title: "Suppliers",
    desc: "KYS-extracted supplier records, curated view.",
    letter: "S",
    color: "blue",
  },
  {
    href: "/dashboard/matches",
    title: "Matches",
    desc: "Full / partial product matches across all suppliers.",
    letter: "M",
    color: "violet",
  },
  {
    href: "/dashboard/coverage",
    title: "Coverage",
    desc: "Cross-supplier heatmap and the uncovered-products gap list.",
    letter: "C",
    color: "teal",
  },
  {
    href: "/dashboard/priority",
    title: "Priority products",
    desc: "The High/Medium/Low list every supplier is matched against.",
    letter: "P",
    color: "amber",
  },
  {
    href: "/dashboard/jobs",
    title: "Job queue",
    desc: "Watch extraction, matching & scorecard jobs process.",
    letter: "J",
    color: "rose",
  },
  {
    href: "/dashboard/upload",
    title: "Upload",
    desc: "Upload a KYS form or a supplier's product list.",
    letter: "U",
    color: "emerald",
  },
];

async function loadStats() {
  const supabase = await createClient();
  const [suppliers, priority, pending, failed] = await Promise.all([
    supabase.from("suppliers").select("id", { count: "exact", head: true }),
    supabase.from("priority_products").select("id", { count: "exact", head: true }),
    supabase
      .from("gemini_jobs")
      .select("id", { count: "exact", head: true })
      .in("status", ["pending", "processing"]),
    supabase
      .from("gemini_jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "failed"),
  ]);
  return {
    suppliers: suppliers.count ?? 0,
    priority: priority.count ?? 0,
    pending: pending.count ?? 0,
    failed: failed.count ?? 0,
  };
}

export default async function DashboardPage() {
  const stats = await loadStats();

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
      <p className="mt-1 text-sm text-slate-500">
        Supplier KYS intake, product matching, and cross-supplier coverage.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <KysUploadCard />

        <Link
          href="/dashboard/database"
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-gradient-to-br from-white to-sky-50 p-6 shadow-sm transition-colors hover:border-sky-300"
        >
          <div>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
                <ellipse cx="12" cy="5" rx="8" ry="3" />
                <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
                <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
              </svg>
            </span>
            <h2 className="mt-3 font-medium text-slate-900">Browse the database</h2>
            <p className="mt-1 text-sm text-slate-500">
              Every row, every column, across suppliers, priority products,
              matches and more — filter, browse, and export whatever you
              need, in your own convenience.
            </p>
          </div>
          <span className="mt-4 inline-block text-sm font-medium text-sky-700">
            Open database →
          </span>
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Suppliers" value={stats.suppliers} color="text-blue-600" />
        <StatCard label="Priority products" value={stats.priority} color="text-amber-600" />
        <StatCard label="Jobs pending" value={stats.pending} color="text-violet-600" />
        <StatCard
          label="Jobs failed"
          value={stats.failed}
          color={stats.failed > 0 ? "text-rose-600" : "text-emerald-600"}
        />
      </div>

      <h2 className="mt-8 text-sm font-medium uppercase tracking-wide text-slate-400">
        More tools
      </h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SECONDARY_CARDS.map((c) => {
          const palette = COLORS[c.color];
          return (
            <Link
              key={c.href}
              href={c.href}
              className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors ${palette.ring}`}
            >
              <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm font-semibold ${palette.chip}`}>
                {c.letter}
              </span>
              <h3 className="mt-3 font-medium text-slate-900">{c.title}</h3>
              <p className="mt-1 text-sm text-slate-500">{c.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className={`text-2xl font-semibold ${color}`}>{value}</div>
      <div className="mt-1 text-xs text-slate-500">{label}</div>
    </div>
  );
}
