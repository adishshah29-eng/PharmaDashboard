import * as XLSX from "xlsx";

/**
 * Read the first worksheet of an .xlsx as an array-of-arrays (row-major).
 * Uses SheetJS in array mode: it survives files containing Excel Tables
 * (which crash exceljs) and array mode avoids the object-key prototype-
 * pollution path. Reads are of admin-uploaded, server-side files only.
 */
export function readSheetRows(buffer: Buffer): unknown[][] {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null });
}

export function cellText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s.length ? s : null;
}
