import ExcelJS from "exceljs";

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

// Map many possible header spellings to our fields.
const HEADER_MAP: { field: keyof ParsedOfferedProduct; patterns: RegExp[] }[] = [
  { field: "product_name", patterns: [/product/i, /brand/i, /item/i, /name/i] },
  { field: "pharma_form", patterns: [/form/i, /dosage/i] },
  { field: "pack_size", patterns: [/pack/i, /pack.?size/i] },
  { field: "composition", patterns: [/composition/i, /molecule/i, /api/i, /ingredient/i, /strength/i] },
  { field: "reference_product", patterns: [/reference|rld/i] },
  { field: "be_reference_product", patterns: [/be.?ref/i, /bio.?equiv/i] },
  { field: "moq", patterns: [/moq/i, /minimum.?order/i] },
  { field: "batch_size", patterns: [/batch/i] },
];

export interface ParsedPriorityProduct {
  product_name: string | null;
  molecule: string | null;
  strength: string | null;
  form: string | null;
  priority_tier: "high" | "medium" | "low" | null;
}

const PRIORITY_HEADER_MAP: {
  field: keyof ParsedPriorityProduct;
  patterns: RegExp[];
}[] = [
  { field: "product_name", patterns: [/product/i, /name/i, /item/i] },
  { field: "molecule", patterns: [/molecule/i, /api/i, /ingredient/i] },
  { field: "strength", patterns: [/strength/i, /dose/i] },
  { field: "form", patterns: [/form/i, /dosage/i] },
  { field: "priority_tier", patterns: [/tier/i, /priority/i] },
];

function cellText(cell: ExcelJS.Cell | undefined): string | null {
  if (!cell) return null;
  const v = cell.value;
  if (v === null || v === undefined) return null;
  if (typeof v === "object") {
    // handle rich text / hyperlink / formula result objects
    if ("text" in v && typeof v.text === "string") return v.text.trim() || null;
    if ("result" in v) return String((v as { result: unknown }).result ?? "").trim() || null;
    return null;
  }
  const s = String(v).trim();
  return s.length ? s : null;
}

/**
 * Deterministically parse a supplier product/quotation .xlsx into offered
 * products. Tabular, so no Gemini call needed here (plan §4.2). The header row
 * is fuzzy-matched to our fields; unrecognized columns are ignored.
 */
export async function parseOfferedProducts(
  buffer: Buffer,
): Promise<ParsedOfferedProduct[]> {
  const wb = new ExcelJS.Workbook();
  // Pass the underlying ArrayBuffer to avoid the Node/ExcelJS Buffer type clash.
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
  await wb.xlsx.load(arrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];

  // Find the header row (first row with >= 2 non-empty cells).
  let headerRowIdx = 1;
  for (let r = 1; r <= Math.min(ws.rowCount, 10); r++) {
    const row = ws.getRow(r);
    let filled = 0;
    row.eachCell(() => (filled += 1));
    if (filled >= 2) {
      headerRowIdx = r;
      break;
    }
  }

  const headerRow = ws.getRow(headerRowIdx);
  const colToField = new Map<number, keyof ParsedOfferedProduct>();
  headerRow.eachCell((cell, col) => {
    const text = cellText(cell) ?? "";
    for (const { field, patterns } of HEADER_MAP) {
      if (colToField.has(col)) break;
      if (patterns.some((p) => p.test(text))) {
        // don't overwrite an already-mapped field with a later column
        if (![...colToField.values()].includes(field)) {
          colToField.set(col, field);
        }
      }
    }
  });

  const products: ParsedOfferedProduct[] = [];
  for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const record: ParsedOfferedProduct = {
      product_name: null,
      pharma_form: null,
      pack_size: null,
      composition: null,
      reference_product: null,
      be_reference_product: null,
      moq: null,
      batch_size: null,
    };
    let any = false;
    colToField.forEach((field, col) => {
      const value = cellText(row.getCell(col));
      if (value) {
        record[field] = value;
        any = true;
      }
    });
    if (any && record.product_name) products.push(record);
  }

  return products;
}

/** Parse a priority-product list .xlsx into priority_products rows. */
export async function parsePriorityProducts(
  buffer: Buffer,
): Promise<ParsedPriorityProduct[]> {
  const wb = new ExcelJS.Workbook();
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
  await wb.xlsx.load(arrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];

  let headerRowIdx = 1;
  for (let r = 1; r <= Math.min(ws.rowCount, 10); r++) {
    let filled = 0;
    ws.getRow(r).eachCell(() => (filled += 1));
    if (filled >= 2) {
      headerRowIdx = r;
      break;
    }
  }

  const colToField = new Map<number, keyof ParsedPriorityProduct>();
  ws.getRow(headerRowIdx).eachCell((cell, col) => {
    const text = cellText(cell) ?? "";
    for (const { field, patterns } of PRIORITY_HEADER_MAP) {
      if (colToField.has(col)) break;
      if (
        patterns.some((p) => p.test(text)) &&
        ![...colToField.values()].includes(field)
      ) {
        colToField.set(col, field);
      }
    }
  });

  const out: ParsedPriorityProduct[] = [];
  for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const rec: ParsedPriorityProduct = {
      product_name: null,
      molecule: null,
      strength: null,
      form: null,
      priority_tier: null,
    };
    let any = false;
    colToField.forEach((field, col) => {
      const value = cellText(row.getCell(col));
      if (!value) return;
      if (field === "priority_tier") {
        const t = value.toLowerCase();
        rec.priority_tier = t.startsWith("h")
          ? "high"
          : t.startsWith("m")
            ? "medium"
            : t.startsWith("l")
              ? "low"
              : null;
      } else {
        rec[field] = value;
      }
      any = true;
    });
    if (any && rec.product_name) out.push(rec);
  }

  return out;
}
