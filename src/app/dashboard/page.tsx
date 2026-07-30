import Link from "next/link";

const CARDS: { href: string; title: string; desc: string }[] = [
  {
    href: "/dashboard/suppliers",
    title: "Suppliers",
    desc: "KYS-extracted supplier records, filterable and exportable.",
  },
  {
    href: "/dashboard/matches",
    title: "Matches",
    desc: "Full / partial product matches across all suppliers.",
  },
  {
    href: "/dashboard/coverage",
    title: "Coverage",
    desc: "Cross-supplier heatmap and the uncovered-products gap list.",
  },
  {
    href: "/dashboard/priority",
    title: "Priority products",
    desc: "The list every supplier is matched against.",
  },
  {
    href: "/dashboard/upload",
    title: "Upload KYS",
    desc: "Upload a KYS .docx to queue it for extraction.",
  },
  {
    href: "/dashboard/jobs",
    title: "Job queue",
    desc: "Watch extraction & matching jobs process.",
  },
];

export default function DashboardPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
      <p className="mt-1 text-sm text-slate-500">
        Supplier KYS intake, product matching, and cross-supplier coverage.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm hover:border-slate-300"
          >
            <h2 className="font-medium text-slate-900">{c.title}</h2>
            <p className="mt-1 text-sm text-slate-500">{c.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
