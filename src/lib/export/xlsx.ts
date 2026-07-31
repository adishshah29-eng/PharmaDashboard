import ExcelJS from "exceljs";
import { flattenCell } from "./format";

/** Serialize rows to a formatted .xlsx buffer (frozen header, auto width). */
export async function toXlsx(
  rows: Record<string, unknown>[],
  columns: string[],
  sheetName = "Export",
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);

  ws.columns = columns.map((c) => ({
    header: c,
    key: c,
    width: Math.min(Math.max(c.length + 2, 14), 60),
  }));

  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];

  for (const row of rows) {
    const flat: Record<string, unknown> = {};
    for (const c of columns) {
      const v = row[c];
      flat[c] = v !== null && typeof v === "object" ? flattenCell(v) : v;
    }
    ws.addRow(flat);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
