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
  priority_tier: "high" | "medium" | "low" | null;
}

const OFFERED_HEADER_MAP: { field: keyof ParsedOfferedProduct; patterns: RegExp[] }[] = [
  { field: "product_name", patterns: [/product/i, /brand/i, /item/i, /name/i] },
  { field: "pharma_form", patterns: [/form/i, /dosage/i] },
  { field: "pack_size", patterns: [/pack/i] },
  { field: "composition", patterns: [/composition/i, /molecule/i, /api/i, /ingredient/i, /strength/i] },
  { field: "reference_product", patterns: [/reference|rld/i] },
  { field: "be_reference_product", patterns: [/be.?ref/i, /bio.?equiv/i] },
  { field: "moq", patterns: [/moq/i, /minimum.?order/i] },
  { field: "batch_size", patterns: [/batch/i] },
];

const PRIORITY_HEADER_MAP: { field: keyof ParsedPriorityProduct; patterns: RegExp[] }[] = [
  { field: "product_name", patterns: [/product/i, /name/i, /item/i] },
  { field: "molecule", patterns: [/molecule/i, /api/i, /ingredient/i] },
  { field: "strength", patterns: [/strength/i, /dose/i] },
  { field: "form", patterns: [/form/i, /dosage/i] },
  { field: "priority_tier", patterns: [/tier/i, /priority/i] },
];

/** Find the header row (first with >= 2 non-empty cells) within the first 10. */
function findHeaderRow(rows: unknown[][]): number {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const filled = (rows[r] ?? []).filter((c) => cellText(c)).length;
    if (filled >= 2) return r;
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
  const h = findHeaderRow(rows);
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

export async function parsePriorityProducts(
  buffer: Buffer,
): Promise<ParsedPriorityProduct[]> {
  const rows = readSheetRows(buffer);
  if (rows.length === 0) return [];
  const h = findHeaderRow(rows);
  const cols = mapColumns<ParsedPriorityProduct>(rows[h] ?? [], PRIORITY_HEADER_MAP);

  const out: ParsedPriorityProduct[] = [];
  for (let r = h + 1; r < rows.length; r++) {
    const rec: ParsedPriorityProduct = {
      product_name: null, molecule: null, strength: null, form: null, priority_tier: null,
    };
    let any = false;
    cols.forEach((field, col) => {
      const v = cellText(rows[r]?.[col]);
      if (!v) return;
      if (field === "priority_tier") {
        const t = v.toLowerCase();
        rec.priority_tier = t.startsWith("h") ? "high" : t.startsWith("m") ? "medium" : t.startsWith("l") ? "low" : null;
      } else {
        rec[field] = v;
      }
      any = true;
    });
    if (any && rec.product_name) out.push(rec);
  }
  return out;
}
