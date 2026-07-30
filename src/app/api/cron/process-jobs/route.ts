import { NextResponse, type NextRequest } from "next/server";
import { processPendingJobs } from "@/lib/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Scheduled job processor. Point Vercel Cron (or any scheduler) here.
 * Protected by CRON_SECRET — send it as `Authorization: Bearer <secret>`.
 * If CRON_SECRET is unset, the route is open (dev only).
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
    const result = await processPendingJobs();
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
