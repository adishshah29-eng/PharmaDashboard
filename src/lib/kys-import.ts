import { readSheetRows, cellText } from "./xlsx-read";

/**
 * Import an already-structured KYS Database spreadsheet (one supplier per row,
 * with a two-row header: row 1 = section (A–I), row 2 = field). Maps directly
 * to the suppliers schema — no Gemini needed, the data is already tabular.
 */

export interface ParsedContact {
  role: string;
  name: string | null;
  email: string | null;
}

export interface ParsedKysSupplier {
  supplier: Record<string, unknown>;
  contacts: ParsedContact[];
}

// Section (row 1) → where its columns go.
function sectionBucket(section: string):
  | "scalar"
  | "contact"
  | "regulatory"
  | "technical"
  | "commercial"
  | "ethics"
  | "attachments"
  | "ignore" {
  if (/MANUFACTURER|IDENTITY|MANUFACTURING|INTERNAL ASSESSMENT/i.test(section)) return "scalar";
  if (/KEY CONTACTS/i.test(section)) return "contact";
  if (/REGULATORY/i.test(section)) return "regulatory";
  if (/TECHNICAL/i.test(section)) return "technical";
  if (/COMMERCIAL/i.test(section)) return "commercial";
  if (/ETHICS/i.test(section)) return "ethics";
  if (/ATTACHMENT/i.test(section)) return "attachments";
  return "ignore";
}

// Scalar-field header → suppliers column.
const SCALAR_MAP: { field: string; pattern: RegExp }[] = [
  { field: "legal_name", pattern: /legal name|^manufacturer/i },
  { field: "country", pattern: /country/i },
  { field: "status", pattern: /supplier status/i },
  { field: "evaluator", pattern: /evaluator/i },
  { field: "year_incorporated", pattern: /incorporation/i },
  { field: "website", pattern: /website/i },
  { field: "registered_address", pattern: /registered address/i },
  { field: "parent_company", pattern: /parent company/i },
  { field: "peps_flag", pattern: /peps/i },
  { field: "product_categories", pattern: /product categories/i },
  { field: "manufacturing_type", pattern: /in-house or contract|contract manufacturing/i },
  { field: "facilities_count", pattern: /facilities.*number/i },
  { field: "facilities_cities", pattern: /facilities.*cities/i },
  { field: "export_countries", pattern: /countries.*export/i },
  { field: "turnover_global", pattern: /global annual turnover/i },
  { field: "turnover_export", pattern: /export turnover/i },
  { field: "turnover_domestic", pattern: /domestic turnover/i },
  { field: "current_ca_distributor", pattern: /current ca distributor/i },
  { field: "red_flags", pattern: /red flags/i },
  { field: "outstanding_info", pattern: /outstanding information/i },
  { field: "preliminary_recommendation", pattern: /preliminary recommendation/i },
];

const NUMERIC_FIELDS = new Set([
  "facilities_count",
  "turnover_global",
  "turnover_export",
  "turnover_domestic",
]);

function slug(header: string): string {
  return header
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
}

function toStatus(v: string | null): string | null {
  if (!v) return null;
  const t = v.toLowerCase();
  if (t.includes("prospect")) return "prospect";
  if (t.includes("negotiat")) return "in_negotiation";
  if (t.includes("under review") || t.includes("review")) return "under_review";
  if (t.includes("active")) return "active";
  return null;
}

function toBool(v: string | null): boolean | null {
  if (!v) return null;
  const t = v.trim().toLowerCase();
  if (["yes", "y", "true"].includes(t)) return true;
  if (["no", "n", "false", "na", "n/a"].includes(t)) return false;
  return null;
}

function toNumber(v: string | null): number | null {
  if (!v) return null;
  const n = parseFloat(v.replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function contactRole(prefix: string): string {
  if (/commercial/i.test(prefix)) return "commercial";
  if (/regulatory|quality/i.test(prefix)) return "regulatory";
  if (/director|general manager/i.test(prefix)) return "director";
  if (/signatory/i.test(prefix)) return "signatory";
  return "other";
}

interface ColPlan {
  col: number;
  bucket: ReturnType<typeof sectionBucket>;
  header: string;
  field?: string; // for scalars
  contactRole?: string; // for contacts
  contactPart?: "name" | "email"; // for contacts
}

export function parseKysDatabase(buffer: Buffer): ParsedKysSupplier[] {
  const rows = readSheetRows(buffer);
  if (rows.length < 3) return [];

  const sectionRow = rows[0] ?? [];
  const headerRow = rows[1] ?? [];

  // Forward-fill section labels across merged header cells.
  const width = Math.max(sectionRow.length, headerRow.length);
  const sections: string[] = [];
  let currentSection = "";
  for (let c = 0; c < width; c++) {
    const s = cellText(sectionRow[c]);
    if (s) currentSection = s;
    sections[c] = currentSection;
  }

  // Build a plan per column.
  const plan: ColPlan[] = [];
  const usedScalar = new Set<string>();
  for (let c = 0; c < width; c++) {
    const header = cellText(headerRow[c]) ?? "";
    const bucket = sectionBucket(sections[c] ?? "");
    if (bucket === "ignore" || !header) continue;

    if (bucket === "scalar") {
      const match = SCALAR_MAP.find(
        (m) => m.pattern.test(header) && !usedScalar.has(m.field),
      );
      if (match) {
        usedScalar.add(match.field);
        plan.push({ col: c, bucket, header, field: match.field });
      }
    } else if (bucket === "contact") {
      const isEmail = /email|mobile|phone/i.test(header);
      const prefix = header.split("—")[0] ?? header;
      plan.push({
        col: c,
        bucket,
        header,
        contactRole: contactRole(prefix),
        contactPart: isEmail ? "email" : "name",
      });
    } else {
      plan.push({ col: c, bucket, header });
    }
  }

  const suppliers: ParsedKysSupplier[] = [];

  for (let r = 2; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const legalNameCol = plan.find((p) => p.field === "legal_name");
    const legalName = cellText(row[legalNameCol?.col ?? 0]);
    if (!legalName) continue; // skip blank rows

    const supplier: Record<string, unknown> = {};
    const groups: Record<string, Record<string, string>> = {
      regulatory: {},
      technical: {},
      commercial: {},
      ethics: {},
      attachments: {},
    };
    const contactAcc: Record<string, ParsedContact> = {};

    for (const p of plan) {
      const value = cellText(row[p.col]);
      if (p.bucket === "scalar" && p.field) {
        if (value === null && p.field !== "legal_name") continue;
        if (p.field === "status") supplier.status = toStatus(value);
        else if (p.field === "peps_flag") supplier.peps_flag = toBool(value);
        else if (NUMERIC_FIELDS.has(p.field)) supplier[p.field] = toNumber(value);
        else supplier[p.field] = value;
      } else if (p.bucket === "contact" && p.contactRole && p.contactPart) {
        if (!value) continue;
        const key = p.contactRole;
        if (!contactAcc[key]) contactAcc[key] = { role: key, name: null, email: null };
        contactAcc[key][p.contactPart] = value;
      } else if (value) {
        groups[p.bucket][slug(p.header)] = value;
      }
    }

    // Attach non-empty jsonb groups.
    for (const [g, obj] of Object.entries(groups)) {
      if (Object.keys(obj).length > 0) supplier[g] = obj;
    }

    const contacts = Object.values(contactAcc).filter((c) => c.name || c.email);
    suppliers.push({ supplier, contacts });
  }

  return suppliers;
}
