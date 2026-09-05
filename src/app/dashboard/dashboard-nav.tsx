"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/login/actions";

type NavLink = { href: string; label: string };

const LINKS: NavLink[] = [
  { href: "/dashboard/database", label: "Database" },
  { href: "/dashboard/suppliers", label: "Suppliers" },
  { href: "/dashboard/matches", label: "Matches" },
  { href: "/dashboard/coverage", label: "Coverage" },
  { href: "/dashboard/priority", label: "Priority" },
  { href: "/dashboard/upload", label: "Upload" },
  { href: "/dashboard/jobs", label: "Jobs" },
];

const ADMIN_LINKS: NavLink[] = [
  { href: "/dashboard/import", label: "Import" },
  { href: "/dashboard/exports", label: "Exports" },
];

export function DashboardNav({
  displayName,
  role,
  isAdmin,
}: {
  displayName: string;
  role: string | null;
  isAdmin: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const links = isAdmin ? [...LINKS, ...ADMIN_LINKS] : LINKS;

  function isActive(href: string) {
    return href === "/dashboard" ? pathname === href : pathname?.startsWith(href);
  }

  return (
    <header className="relative border-b border-slate-200 bg-white">
      <div className="h-1 bg-gradient-to-r from-blue-600 via-sky-500 to-teal-400" />
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-sky-500 text-xs font-bold text-white shadow-sm">
              K
            </span>
            KYS Platform
          </Link>
          <nav className="hidden items-center gap-5 lg:flex">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`border-b-2 py-0.5 text-sm transition-colors ${
                  isActive(l.href)
                    ? "border-blue-600 font-medium text-blue-700"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-4 text-sm lg:flex">
          <span className="text-slate-500">
            {displayName}
            {role ? (
              <span
                className={`ml-2 rounded px-2 py-0.5 text-xs font-medium ${
                  role === "admin" ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"
                }`}
              >
                {role}
              </span>
            ) : null}
          </span>
          <form action={logout}>
            <button
              type="submit"
              className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          </form>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Toggle menu"
          className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 lg:hidden"
        >
          {open ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M6 18L18 6" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          )}
        </button>
      </div>

      {open && (
        <div className="border-t border-slate-200 bg-white px-6 py-4 lg:hidden">
          <nav className="flex flex-col gap-3">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className={`text-sm ${
                  isActive(l.href) ? "font-medium text-blue-700" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
            <span className="text-slate-500">
              {displayName}
              {role ? (
                <span
                  className={`ml-2 rounded px-2 py-0.5 text-xs font-medium ${
                    role === "admin" ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {role}
                </span>
              ) : null}
            </span>
            <form action={logout}>
              <button
                type="submit"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
