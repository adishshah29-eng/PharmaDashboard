import * as XLSX from "xlsx";
import { readSheetRows, cellText } from "./xlsx-read";

export interface ParsedOfferedProduct {
  product_name: string | null;
  pharma_form: string | null;
  pack_size: string | null;
  composition: string | null;
  reference_product: string | null;
  be_reference_product: string | null;
  moq: string | null;
  batch_size: string | null;
}

export interface ParsedPriorityProduct {
  product_name: string | null;
  molecule: string | null;
  strength: string | null;
  form: string | null;
  pack_presentation: string | null;
  priority_tier: "high" | "medium" | "low" | null;
}

// Ordered most-specific-first: "product_name" uses a broad /product/i pattern
// that would otherwise swallow columns like "BE Reference Product" (which
// also contains the word "product"), since mapColumns takes the first field
// in this list whose pattern matches. Narrower fields must come first so
// their more specific pattern claims the column before the generic one does.
const OFFERED_HEADER_MAP: { field: keyof ParsedOfferedProduct; patterns: RegExp[] }[] = [
  { field: "be_reference_product", patterns: [/be.?ref/i, /bio.?equiv/i] },
  { field: "reference_product", patterns: [/reference|rld/i] },
  { field: "moq", patterns: [/moq/i, /minimum.?order/i] },
  { field: "batch_size", patterns: [/batch/i] },
  { field: "pack_size", patterns: [/pack/i] },
  { field: "composition", patterns: [/composition/i, /molecule/i, /api/i, /ingredient/i, /strength/i] },
  { field: "pharma_form", patterns: [/form/i, /dosage/i] },
  { field: "product_name", patterns: [/product/i, /brand/i, /item/i, /name/i] },
];

const PRIORITY_HEADER_MAP: { field: keyof ParsedPriorityProduct; patterns: RegExp[] }[] = [
  { field: "product_name", patterns: [/product/i, /name/i, /item/i] },
  { field: "molecule", patterns: [/molecule/i, /api/i, /ingredient/i, /description/i] },
  { field: "strength", patterns: [/strength/i, /dose/i] },
  { field: "form", patterns: [/form/i, /dosage/i] },
  { field: "pack_presentation", patterns: [/pack/i] },
  { field: "priority_tier", patterns: [/tier/i, /priority/i] },
];

/** Sheet names that name a tier directly (the HIMedLow workbook shape). */
const TIER_SHEET_RE = /^(high|medium|low)$/i;

function tierFromSheetName(name: string): "high" | "medium" | "low" | null {
  const m = TIER_SHEET_RE.exec(name.trim());
  return m ? (m[1].toLowerCase() as "high" | "medium" | "low") : null;
}

// Real column headers are short, concise labels. Long instructional/
// description cells can *also* contain a keyword somewhere inside a full
// sentence (e.g. "...covers costs... included in the Pack Price...") — cap
// the length so those don't get mistaken for header cells.
const MAX_HEADER_CELL_LENGTH = 40;

/**
 * Find the header row within the first 15 rows. Some real-world exports (e.g.
 * quotation sheets) have an instructions/group-label row above the actual
 * column names — picking the first row with >= 2 filled cells would grab
 * that row and treat the real header row as data. Instead, score every
 * candidate row by how many short, header-shaped cells match a known field
 * pattern and take the best one.
 */
function findHeaderRow(rows: unknown[][], patterns: RegExp[]): number {
  let bestRow = -1;
  let bestScore = 0;
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const cells = (rows[r] ?? []).map((c) => cellText(c) ?? "");
    const filled = cells.filter(Boolean).length;
    if (filled < 2) continue;
    const score = cells.filter(
      (c) => c.length > 0 && c.length <= MAX_HEADER_CELL_LENGTH && patterns.some((p) => p.test(c)),
    ).length;
    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
    }
  }
  if (bestRow >= 0) return bestRow;
  // Nothing scored — fall back to the first non-sparse row.
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    if ((rows[r] ?? []).filter((c) => cellText(c)).length >= 2) return r;
  }
  return 0;
}

function mapColumns<T>(
  headerRow: unknown[],
  map: { field: keyof T; patterns: RegExp[] }[],
): Map<number, keyof T> {
  const colToField = new Map<number, keyof T>();
  headerRow.forEach((cell, col) => {
    const text = cellText(cell) ?? "";
    if (colToField.has(col)) return;
    for (const { field, patterns } of map) {
      if (patterns.some((p) => p.test(text)) && ![...colToField.values()].includes(field)) {
        colToField.set(col, field);
        break;
      }
    }
  });
  return colToField;
}

export async function parseOfferedProducts(
  buffer: Buffer,
): Promise<ParsedOfferedProduct[]> {
  const rows = readSheetRows(buffer);
  if (rows.length === 0) return [];
  const h = findHeaderRow(rows, OFFERED_HEADER_MAP.flatMap((m) => m.patterns));
  const cols = mapColumns<ParsedOfferedProduct>(rows[h] ?? [], OFFERED_HEADER_MAP);

  const out: ParsedOfferedProduct[] = [];
  for (let r = h + 1; r < rows.length; r++) {
    const rec: ParsedOfferedProduct = {
      product_name: null, pharma_form: null, pack_size: null, composition: null,
      reference_product: null, be_reference_product: null, moq: null, batch_size: null,
    };
    let any = false;
    cols.forEach((field, col) => {
      const v = cellText(rows[r]?.[col]);
      if (v) { rec[field] = v; any = true; }
    });
    if (any && rec.product_name) out.push(rec);
  }
  return out;
}

function parsePriorityRows(
  rows: unknown[][],
  forcedTier: "high" | "medium" | "low" | null,
): ParsedPriorityProduct[] {
  if (rows.length === 0) return [];
  const h = findHeaderRow(rows, PRIORITY_HEADER_MAP.flatMap((m) => m.patterns));
  const cols = mapColumns<ParsedPriorityProduct>(rows[h] ?? [], PRIORITY_HEADER_MAP);

  const out: ParsedPriorityProduct[] = [];
  for (let r = h + 1; r < rows.length; r++) {
    const rec: ParsedPriorityProduct = {
      product_name: null, molecule: null, strength: null, form: null,
      pack_presentation: null, priority_tier: forcedTier,
    };
    let any = false;
    cols.forEach((field, col) => {
      const v = cellText(rows[r]?.[col]);
      if (!v) return;
      if (field === "priority_tier") {
        if (!forcedTier) {
          const t = v.toLowerCase();
          rec.priority_tier = t.startsWith("h") ? "high" : t.startsWith("m") ? "medium" : t.startsWith("l") ? "low" : null;
        }
      } else {
        rec[field] = v;
      }
      any = true;
    });
    if (any && rec.product_name) out.push(rec);
  }
  return out;
}

export async function parsePriorityProducts(
  buffer: Buffer,
): Promise<ParsedPriorityProduct[]> {
  const rows = readSheetRows(buffer);
  return parsePriorityRows(rows, null);
}

/**
 * Like parsePriorityProducts, but reads every sheet in the workbook. A sheet
 * named "High"/"Medium"/"Low" (case-insensitive) supplies the tier for every
 * row on it directly — the HIMedLow reference workbook has no tier column at
 * all, only three tier-named sheets. Any other sheet falls back to the
 * single-sheet behavior (a tier column, if present).
 */
export async function parsePriorityProductsMultiSheet(
  buffer: Buffer,
): Promise<ParsedPriorityProduct[]> {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const out: ParsedPriorityProduct[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null });
    out.push(...parsePriorityRows(rows, tierFromSheetName(name)));
  }
  return out;
}
