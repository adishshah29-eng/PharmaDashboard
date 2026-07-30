import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "@/app/login/actions";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // profiles row carries the role (admin | viewer). May be null if the
  // account has no profile yet — treated as no access by RLS.
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <nav className="flex items-center gap-6">
            <Link href="/dashboard" className="font-semibold text-slate-900">
              KYS Platform
            </Link>
            <Link
              href="/dashboard/suppliers"
              className="text-sm text-slate-600 hover:text-slate-900"
            >
              Suppliers
            </Link>
            <Link
              href="/dashboard/matches"
              className="text-sm text-slate-600 hover:text-slate-900"
            >
              Matches
            </Link>
            <Link
              href="/dashboard/coverage"
              className="text-sm text-slate-600 hover:text-slate-900"
            >
              Coverage
            </Link>
            <Link
              href="/dashboard/priority"
              className="text-sm text-slate-600 hover:text-slate-900"
            >
              Priority
            </Link>
            <Link
              href="/dashboard/upload"
              className="text-sm text-slate-600 hover:text-slate-900"
            >
              Upload
            </Link>
            <Link
              href="/dashboard/jobs"
              className="text-sm text-slate-600 hover:text-slate-900"
            >
              Jobs
            </Link>
            {profile?.role === "admin" && (
              <Link
                href="/dashboard/import"
                className="text-sm text-slate-600 hover:text-slate-900"
              >
                Import
              </Link>
            )}
            {profile?.role === "admin" && (
              <Link
                href="/dashboard/exports"
                className="text-sm text-slate-600 hover:text-slate-900"
              >
                Exports
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-slate-500">
              {profile?.full_name ?? user.email}
              {profile?.role ? (
                <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {profile.role}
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
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
