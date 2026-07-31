import { flattenCell } from "./format";

function escapeCell(value: unknown): string {
  let s = flattenCell(value);
  if (/[",\n\r]/.test(s)) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Serialize rows to CSV. Prepends a UTF-8 BOM so Excel opens accented
 * pharma names correctly.
 */
export function toCsv(
  rows: Record<string, unknown>[],
  columns: string[],
): string {
  const header = columns.map(escapeCell).join(",");
  const body = rows
    .map((row) => columns.map((c) => escapeCell(row[c])).join(","))
    .join("\r\n");
  return "﻿" + header + "\r\n" + body;
}
