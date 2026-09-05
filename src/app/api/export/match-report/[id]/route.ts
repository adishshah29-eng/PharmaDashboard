import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loadSupplierMatchReport } from "@/lib/match-report-data";
import { buildMatchReportWorkbook } from "@/lib/export/match-report";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const report = await loadSupplierMatchReport(supabase, id);
  if (!report) {
    return NextResponse.json({ error: "supplier not found" }, { status: 404 });
  }

  const buf = await buildMatchReportWorkbook(
    report.fullMatches,
    report.partialMatches,
    report.summary,
  );

  await supabase.from("export_log").insert({
    exported_by: user.id,
    dataset: "match_report",
    format: "xlsx",
    filters: { supplier_id: id },
    row_count: report.fullMatches.length + report.partialMatches.length,
  });

  const filename = `${report.company.replace(/[^a-zA-Z0-9._-]/g, "_")}-match-report`;
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
    },
  });
}
