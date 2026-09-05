import { NextResponse, type NextRequest } from "next/server";
import { processPendingJobs } from "@/lib/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Scheduled job processor. Point Vercel Cron (or any scheduler) here.
 * Protected by CRON_SECRET — send it as `Authorization: Bearer <secret>`.
 * If CRON_SECRET is unset, the route is open (dev only).
 *
 * Runs once/day (vercel.json) — Vercel's Hobby plan only allows a cron job
 * to fire once per day, so a tighter schedule (e.g. every 2 minutes) gets
 * silently rejected/disabled at deploy time. The admin "Process pending"
 * button on the Jobs page is the real-time path; this is a daily backstop,
 * so it drains a bigger batch per run (still comfortably within the 60s
 * function limit at ~6s/job).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  try {
    const result = await processPendingJobs(8);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
