/**
 * Flatten a jsonb detail group (regulatory / technical / commercial / ethics /
 * attachments) into readable "key: value" text instead of a raw JSON blob, so
 * exported cells read like the original spreadsheet rather than `{"a":"b"}`.
 */
export function flattenCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value !== "object") return String(value);
  if (Array.isArray(value)) {
    return value.map((v) => flattenCell(v)).join("; ");
  }
  return Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
    .join(" | ");
}
