import ExcelJS from "exceljs";

export interface MatchReportRow {
  priority_tier: string | null;
  requested_product: string | null;
  requested_form: string | null;
  requested_pack: string | null;
  matched_product: string | null;
  matched_form_pack: string | null;
  dossier_status: string | null;
  remarks: string | null;
}

export interface MatchReportSummary {
  company: string;
  productListDate: string | null;
  totalProducts: number;
  exactMatches: number;
  portfolioFitPercent: number;
  rubricTier: string;
}

const FULL_COLUMNS: { header: string; key: keyof MatchReportRow; width: number }[] = [
  { header: "Priority", key: "priority_tier", width: 12 },
  { header: "Requested Product (Your List)", key: "requested_product", width: 32 },
  { header: "Requested Form", key: "requested_form", width: 24 },
  { header: "Requested Pack", key: "requested_pack", width: 22 },
  { header: "Supplier Product / Strength", key: "matched_product", width: 32 },
  { header: "Supplier Dosage Form / Pack", key: "matched_form_pack", width: 28 },
  { header: "Dossier Status", key: "dossier_status", width: 16 },
  { header: "Remarks", key: "remarks", width: 30 },
];

function addMatchSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  rows: MatchReportRow[],
) {
  const ws = wb.addWorksheet(sheetName);
  ws.columns = FULL_COLUMNS;
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const row of rows) ws.addRow(row);
}

/**
 * Two-sheet workbook shaped like the reference "Biomatrix_Vs_Priority_Match_
 * Grid.xlsx": a Full Matches sheet, a Partial Matches sheet, and a Summary.
 */
export async function buildMatchReportWorkbook(
  fullMatches: MatchReportRow[],
  partialMatches: MatchReportRow[],
  summary: MatchReportSummary,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();

  addMatchSheet(wb, "Full Matches", fullMatches);
  addMatchSheet(wb, "Partial Matches", partialMatches);

  const summarySheet = wb.addWorksheet("Summary");
  summarySheet.columns = [
    { header: "", key: "label", width: 24 },
    { header: "", key: "value", width: 30 },
  ];
  summarySheet.addRows([
    { label: "Company", value: summary.company },
    { label: "Product List Date", value: summary.productListDate ?? "—" },
    { label: "Total Products", value: summary.totalProducts },
    { label: "Exact Matches", value: summary.exactMatches },
    { label: "Portfolio Fit %", value: `${summary.portfolioFitPercent.toFixed(1)}%` },
    { label: "Rubric Tier", value: summary.rubricTier },
  ]);
  summarySheet.getColumn(1).font = { bold: true };

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
