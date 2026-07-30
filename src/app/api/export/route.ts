import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildQuery } from "@/lib/export/query";
import { toCsv } from "@/lib/export/csv";
import { toXlsx } from "@/lib/export/xlsx";
import type { ExportRequest } from "@/lib/export/types";

export const dynamic = "force-dynamic";

/**
 * Filtered export endpoint (plan §5.3). Runs one RLS-scoped query from the
 * same filter payload the table uses, writes an audit row, and streams a file.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: ExportRequest;
  try {
    body = (await request.json()) as ExportRequest;
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }

  let rows: Record<string, unknown>[];
  let columns: string[];
  try {
    ({ rows, columns } = await buildQuery(supabase, body));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // Audit — who exported what, with which filters (RLS: insert own row).
  await supabase.from("export_log").insert({
    exported_by: user.id,
    dataset: body.dataset,
    format: body.format,
    filters: body,
    row_count: rows.length,
  });

  const filename = `${body.dataset}-${Date.now()}`;

  if (body.format === "xlsx") {
    const buf = await toXlsx(rows, columns, body.dataset);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
      },
    });
  }

  const csv = toCsv(rows, columns);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}.csv"`,
    },
  });
}
