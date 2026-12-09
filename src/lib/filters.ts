import { CATEGORIES, JOB_TYPES, isSource, isStage, type SourceId, type Stage } from "./meta";

export type SortKey = "new" | "company" | "category" | "type" | "country" | "start" | "opens" | "closes" | "stage";
export const SORT_KEYS: SortKey[] = ["new", "company", "category", "type", "country", "start", "opens", "closes", "stage"];

export type JobFilters = {
  src: SourceId | "";
  q: string;
  cat: string;
  type: string;
  country: string;
  /** start buckets: "2027-Q1", "summer-2027", "year-2027", "immediate", "unknown" (several = OR) */
  start: string[];
  status: "open" | "closed" | "all";
  fresh: "" | "sync" | "3" | "7";
  stage: Stage | "all" | "active" | "todo";
  /** closes within N days */
  closes: number;
  hidden: boolean;
  sort: SortKey;
  dir: "asc" | "desc";
  page: number;
};

export type SP = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseFilters(sp: SP): JobFilters {
  const src = one(sp.src);
  const status = one(sp.status);
  const fresh = one(sp.fresh);
  const stage = one(sp.stage);
  const sort = one(sp.sort) as SortKey;
  const cat = one(sp.cat);
  const type = one(sp.type);
  return {
    src: isSource(src) ? src : "",
    q: one(sp.q).slice(0, 100),
    cat: (CATEGORIES as readonly string[]).includes(cat) ? cat : "",
    type: (JOB_TYPES as readonly string[]).includes(type) ? type : "",
    country: one(sp.country).slice(0, 60),
    start: one(sp.start)
      .split(",")
      .filter((k) => /^(immediate|unknown|\d{4}-Q[1-4]|summer-\d{4}|spring-\d{4}|year-\d{4})$/.test(k))
      .slice(0, 30),
    status: status === "closed" || status === "all" ? status : "open",
    fresh: fresh === "sync" || fresh === "3" || fresh === "7" ? fresh : "",
    stage: isStage(stage) || stage === "active" || stage === "todo" ? (stage as Stage | "active" | "todo") : "all",
    closes: Math.max(0, Math.min(365, Math.floor(Number(one(sp.closes)) || 0))),
    hidden: one(sp.hidden) === "1",
    sort: SORT_KEYS.includes(sort) ? sort : "new",
    dir: one(sp.dir) === "asc" ? "asc" : one(sp.dir) === "desc" ? "desc" : defaultDir(SORT_KEYS.includes(sort) ? sort : "new"),
    page: Math.max(1, Math.min(1000, Math.floor(Number(one(sp.page)) || 1))),
  };
}

export function defaultDir(sort: SortKey): "asc" | "desc" {
  return sort === "new" || sort === "opens" ? "desc" : "asc";
}

/** Positive int4 id from a route segment, or null (→ 404). */
export function parseId(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null;
}

/** Human label for a start bucket key. */
export function startBucketLabel(key: string) {
  if (key === "immediate") return "Immediate";
  if (key === "unknown") return "Not stated";
  let m = key.match(/^(\d{4})-Q([1-4])$/);
  if (m) return `Q${m[2]} ${m[1]}`;
  m = key.match(/^(summer|spring|year)-(\d{4})$/);
  if (m) return m[1] === "year" ? `${m[2]} (no month)` : `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}`;
  return key;
}

/** Build a /jobs-style href keeping the current params and applying changes. */
export function hrefWith(base: string, sp: SP, changes: Record<string, string | null>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) p.set(k, v);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === "") p.delete(k);
    else p.set(k, v);
  }
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}
