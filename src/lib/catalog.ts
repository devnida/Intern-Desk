// Shapes the server sends to the browser (no server-only imports: used on both sides).
import type { Requirement, Requirements, SourceId, Stage } from "./meta";

/** One role as served by /api/catalog: public data only, no personal state. */
export type CatalogJob = {
  id: number;
  title: string;
  company: string;
  company_id: number | null;
  locations: string[];
  countries: string[];
  category: string;
  subcategory: string | null;
  job_type: string;
  start_period: string | null;
  start_month: string | null;
  start_estimated: boolean;
  opens_at: string | null;
  closes_at: string | null;
  rolling: boolean | null;
  apply_url: string | null;
  requirements: Requirements | null;
  first_seen: string;
  closed_at: string | null;
  /** found by the very first sync of its tracker (never "new") */
  initial: boolean;
  primary_source: string;
  /** every tracker that ever listed the role */
  sources: SourceId[];
  /** trackers that list it right now */
  live_sources: SourceId[];
};

export type CatalogCompany = {
  id: number;
  name: string;
  tier: string | null;
  hr_email: string | null;
  careers_url: string | null;
  website: string | null;
  sources: string[];
  total_roles: number;
};

export type SyncInfo = {
  finished: string | null;
  started: string | null;
  /** no finished sync in the last 36 hours */
  stale: boolean;
  failing: string[];
};

export type Catalog = {
  generated_at: string;
  /** roles first seen since then are "new" */
  new_since: string;
  /** closed roles are kept for this many days */
  closed_days: number;
  sync: SyncInfo;
  jobs: CatalogJob[];
  companies: CatalogCompany[];
};

export type JobStatus = "open" | "closed" | "deadline" | "start_passed";

/** A role with the visitor's own state merged in (what the tables render). */
export type JobRow = CatalogJob & {
  is_new: boolean;
  is_open: boolean;
  status: JobStatus;
  stage: Stage;
  follow_up: string | null;
  applied_at: string | null;
  has_notes: boolean;
  checklist: Record<string, boolean>;
};

/** Enough of a role to show it after it drops out of the catalog (closed long ago, merged). */
export type JobSnap = Pick<
  CatalogJob,
  "title" | "company" | "company_id" | "category" | "job_type" | "countries" | "locations" | "start_period" | "closes_at" | "apply_url"
>;

export function snapOf(j: JobSnap): JobSnap {
  return {
    title: j.title,
    company: j.company,
    company_id: j.company_id,
    category: j.category,
    job_type: j.job_type,
    countries: j.countries,
    locations: j.locations,
    start_period: j.start_period,
    closes_at: j.closes_at,
    apply_url: j.apply_url,
  };
}

// ------------------------------------------------------------ wire format
// ~11k roles as JSON objects are ~8 MB; as rows of values with repeated strings (companies,
// categories, countries, cities…) replaced by dictionary indexes they are a fraction of that.

const JOB_FIELDS = [
  "id", "title", "company", "company_id", "locations", "countries", "category", "subcategory", "job_type", "start_period",
  "start_month", "start_estimated", "opens_at", "closes_at", "rolling", "apply_url", "requirements", "first_seen",
  "closed_at", "initial", "primary_source", "sources", "live_sources",
] as const satisfies readonly (keyof CatalogJob)[];

/** Fields whose strings (or string arrays) go through the dictionary. */
const DICT = new Set<string>([
  "company", "locations", "countries", "category", "subcategory", "job_type", "start_period", "start_month", "primary_source", "sources", "live_sources",
]);
const BOOL = new Set<string>(["start_estimated", "rolling", "initial"]);

const GOOGLE = "https://www.google.com/search?q=";
const TIME = new Set<string>(["first_seen", "closed_at"]);
const REQ_KEYS = ["cv", "cover_letter", "written_answers"] as const;
const REQ_CODE: Record<string, string> = { required: "r", optional: "o", no: "n" };
const REQ_NAME: Record<string, Requirement> = { r: "required", o: "optional", n: "no" };
const COMPANY_FIELDS = ["id", "name", "tier", "hr_email", "careers_url", "website", "sources", "total_roles"] as const satisfies readonly (keyof CatalogCompany)[];

/** Wire value of one field (null = absent). */
function pack(f: string, v: unknown, ref: (s: string) => number): unknown {
  if (v === null || v === undefined) return null;
  if (BOOL.has(f)) return v ? 1 : 0;
  if (DICT.has(f)) return Array.isArray(v) ? v.map((s) => ref(String(s))) : ref(String(v));
  // timestamps as epoch seconds
  if (TIME.has(f)) return Math.floor(new Date(String(v)).getTime() / 1000); // floored like new_since
  // web searches for Trakvia roles: only the query
  if (f === "apply_url" && String(v).startsWith(GOOGLE)) return `g:${decodeURIComponent(String(v).slice(GOOGLE.length))}`;
  // {"cv":"required","cover_letter":"no"} -> "rn-"
  if (f === "requirements") return REQ_KEYS.map((k) => REQ_CODE[(v as Requirements)[k] ?? ""] ?? "-").join("");
  return v;
}

function unpack(f: string, v: unknown, dict: string[]): unknown {
  if (v === null || v === undefined) {
    if (f === "locations" || f === "countries" || f === "sources" || f === "live_sources") return [];
    return f === "start_estimated" || f === "initial" ? false : null;
  }
  if (BOOL.has(f)) return v === 1;
  if (DICT.has(f)) return Array.isArray(v) ? v.map((x) => dict[x as number]) : dict[v as number];
  if (TIME.has(f)) return new Date((v as number) * 1000).toISOString();
  if (f === "apply_url" && typeof v === "string" && v.startsWith("g:")) return GOOGLE + encodeURIComponent(v.slice(2));
  if (f === "requirements" && typeof v === "string") {
    const out: Requirements = {};
    REQ_KEYS.forEach((k, i) => {
      if (REQ_NAME[v[i]]) out[k] = REQ_NAME[v[i]];
    });
    return out;
  }
  return v;
}

const trim = (row: unknown[]) => {
  while (row.length && row[row.length - 1] === null) row.pop();
  return row;
};

export type WireCatalog = Omit<Catalog, "jobs" | "companies"> & {
  fields: string[];
  company_fields: string[];
  dict: string[];
  rows: unknown[][];
  company_rows: unknown[][];
};

export function encodeCatalog(c: Catalog): WireCatalog {
  const dict: string[] = [];
  const index = new Map<string, number>();
  const ref = (s: string) => {
    let i = index.get(s);
    if (i === undefined) {
      i = dict.length;
      dict.push(s);
      index.set(s, i);
    }
    return i;
  };
  const rows = c.jobs.map((j) => trim(JOB_FIELDS.map((f) => pack(f, j[f], ref))));
  const company_rows = c.companies.map((co) => trim(COMPANY_FIELDS.map((f) => (f === "sources" ? co.sources.map(ref) : (co[f] ?? null)))));
  const { jobs: _j, companies: _c, ...rest } = c;
  void _j;
  void _c;
  return { ...rest, fields: [...JOB_FIELDS], company_fields: [...COMPANY_FIELDS], dict, rows, company_rows };
}

export function decodeCatalog(w: WireCatalog): Catalog {
  const { fields, company_fields, dict, rows, company_rows, ...rest } = w;
  const jobs = rows.map((row) => {
    const o: Record<string, unknown> = {};
    fields.forEach((f, i) => (o[f] = unpack(f, row[i], dict)));
    return o as CatalogJob;
  });
  const companies = company_rows.map((row) => {
    const o: Record<string, unknown> = {};
    company_fields.forEach((f, i) => (o[f] = f === "sources" ? ((row[i] as number[] | undefined) ?? []).map((x) => dict[x]) : (row[i] ?? null)));
    return o as CatalogCompany;
  });
  return { ...rest, jobs, companies };
}
