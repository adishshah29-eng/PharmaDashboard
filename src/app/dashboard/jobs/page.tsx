import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth";
import type { GeminiJob } from "@/lib/types";
import { ProcessButton } from "./process-button";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700",
  processing: "bg-blue-100 text-blue-700",
  done: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-700",
};

export default async function JobsPage() {
  const supabase = await createClient();
  const admin = await isAdmin();

  const { data } = await supabase
    .from("gemini_jobs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  const jobs = (data as GeminiJob[] | null) ?? [];

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Job queue</h1>
          <p className="mt-1 text-sm text-slate-500">
            Gemini extraction &amp; matching jobs, processed rate-limit-safe.
          </p>
        </div>
        {admin && <ProcessButton />}
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              {["type", "status", "attempts", "created", "error"].map((h) => (
                <th
                  key={h}
                  className="px-3 py-2 text-left font-medium text-slate-600"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {jobs.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                  No jobs yet.
                </td>
              </tr>
            )}
            {jobs.map((job) => (
              <tr key={job.id}>
                <td className="px-3 py-2 text-slate-700">{job.job_type}</td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${
                      STATUS_STYLES[job.status] ?? "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {job.status}
                  </span>
                </td>
                <td className="px-3 py-2 text-slate-500">{job.attempts}</td>
                <td className="px-3 py-2 text-slate-500">
                  {new Date(job.created_at).toLocaleString()}
                </td>
                <td className="max-w-md truncate px-3 py-2 text-red-600">
                  {job.error ?? ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
