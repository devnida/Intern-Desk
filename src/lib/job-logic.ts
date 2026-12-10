// What used to be SQL in the private version: status, filters, sorting, counts and statistics,
// computed in the browser from the public catalog plus the visitor's local data.

import { CHECKLIST, SOURCES, STAGES, type SourceId, type Stage } from "./meta";
import type { CatalogJob, JobRow, JobStatus } from "./catalog";
import type { AppRecord, LocalData } from "./local-store";
import type { JobFilters, SortKey } from "./filters";
import { addDays, mondayOf, zurichDay, zurichToday } from "./dates";

// ----------------------------------------------------------------- status

/**
 * The internship should already have started: the start month is more than 2 months ago
 * (a year-only start such as "2026" only once that year is over).
 */
export function startPassed(j: Pick<CatalogJob, "start_month" | "start_period">, today: string) {
  if (!j.start_month || j.start_period === "Immediate") return false;
  if (j.start_period && /^\d{4}$/.test(j.start_period)) return Number(j.start_period) < Number(today.slice(0, 4));
  return j.start_month < addMonths(today, -2).slice(0, 7);
}

function addMonths(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
}

export function jobStatus(j: CatalogJob, today: string): JobStatus {
  if (j.closed_at) return "closed";
  if (j.closes_at && j.closes_at < today) return "deadline";
  if (startPassed(j, today)) return "start_passed";
  return "open";
}

/** Start period bucket for the filter: quarter of the first start month, with Summer/Spring/year-only kept apart. */
export function startBucket(j: Pick<CatalogJob, "start_month" | "start_period">) {
  const p = j.start_period;
  const m = j.start_month;
  if (!p || !m) return "unknown";
  if (p === "Immediate") return "immediate";
  if (/^summer/i.test(p)) return `summer-${m.slice(0, 4)}`;
  if (/^spring/i.test(p)) return `spring-${m.slice(0, 4)}`;
  if (/^\d{4}$/.test(p)) return `year-${p}`;
  return `${m.slice(0, 4)}-Q${Math.floor((Number(m.slice(5, 7)) - 1) / 3) + 1}`;
}

// ------------------------------------------------------------------ merge

export type Ctx = { today: string; newSince: string; local: LocalData };

export function makeCtx(newSince: string, local: LocalData): Ctx {
  return { today: zurichToday(), newSince, local };
}

const NO_CHECKS: Record<string, boolean> = {};

export function toRow(j: CatalogJob, ctx: Ctx): JobRow {
  const a: AppRecord | undefined = ctx.local.apps[String(j.id)];
  const status = jobStatus(j, ctx.today);
  return {
    ...j,
    is_new: !j.initial && j.first_seen >= ctx.newSince,
    is_open: status === "open",
    status,
    stage: a?.stage ?? "new",
    follow_up: a?.follow_up ?? null,
    applied_at: a?.applied_at ?? null,
    has_notes: Boolean(a?.notes),
    checklist: a?.checklist ?? NO_CHECKS,
  };
}

/** A tracked role that is no longer in the catalog, rebuilt from the copy saved with it. */
export function rowFromSnap(id: number, a: AppRecord): JobRow {
  // without a saved copy (old or hand-edited backups) the stage and notes still need a row
  const s = a.snap ?? { title: `Role #${id}`, company: "Unknown company", company_id: null, category: "Other", job_type: "Other",
    countries: [], locations: [], start_period: null, closes_at: null, apply_url: null };
  return {
    id,
    title: s.title,
    company: s.company,
    company_id: s.company_id,
    locations: s.locations,
    countries: s.countries,
    category: s.category,
    subcategory: null,
    job_type: s.job_type,
    start_period: s.start_period,
    start_month: null,
    start_estimated: false,
    opens_at: null,
    closes_at: s.closes_at,
    rolling: null,
    apply_url: s.apply_url,
    requirements: null,
    first_seen: a.events[0]?.at ?? a.updated_at,
    closed_at: a.updated_at,
    initial: true,
    primary_source: "",
    sources: [],
    live_sources: [],
    is_new: false,
    is_open: false,
    status: "closed",
    stage: a.stage,
    follow_up: a.follow_up,
    applied_at: a.applied_at,
    has_notes: Boolean(a.notes),
    checklist: a.checklist,
  };
}

/** Every role the visitor has acted on, from the catalog or from its saved copy. */
export function trackedRows(byId: Map<number, CatalogJob>, ctx: Ctx): JobRow[] {
  const out: JobRow[] = [];
  for (const [k, a] of Object.entries(ctx.local.apps)) {
    const id = Number(k);
    const j = byId.get(id);
    const row = j ? toRow(j, ctx) : rowFromSnap(id, a);
    if (row) out.push(row);
  }
  return out;
}

export function isHidden(r: Pick<JobRow, "stage" | "company_id" | "category">, local: LocalData) {
  if (r.stage !== "new") return false; // roles you work on always stay visible
  return (r.company_id !== null && String(r.company_id) in local.hidden.companies) || r.category in local.hidden.categories;
}

// ---------------------------------------------------------------- filters

function matches(r: JobRow, f: JobFilters, ctx: Ctx, opts: { ignoreStage?: boolean } = {}) {
  if (f.src && !r.live_sources.includes(f.src)) return false;
  if (f.closes && !(r.closes_at && r.closes_at <= addDays(ctx.today, f.closes))) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    if (!r.title.toLowerCase().includes(q) && !r.company.toLowerCase().includes(q) && !r.locations.join(" ").toLowerCase().includes(q)) return false;
  }
  if (f.cat && r.category !== f.cat) return false;
  if (f.type && r.job_type !== f.type) return false;
  if (f.country && !r.countries.includes(f.country)) return false;
  if (f.start.length && !f.start.includes(startBucket(r))) return false;
  if (f.status === "open" && !r.is_open) return false;
  if (f.status === "closed" && r.is_open) return false;
  if (f.fresh === "sync" && !r.is_new) return false;
  if ((f.fresh === "3" || f.fresh === "7") && (r.initial || r.first_seen < new Date(Date.now() - Number(f.fresh) * 86400000).toISOString())) return false;
  if (!opts.ignoreStage) {
    if (f.stage === "active" && !["interested", "applied", "interview", "offer"].includes(r.stage)) return false;
    if (f.stage === "todo" && r.stage !== "new" && r.stage !== "interested") return false;
    if (f.stage !== "all" && f.stage !== "active" && f.stage !== "todo" && r.stage !== f.stage) return false;
  }
  if (!f.hidden && isHidden(r, ctx.local)) return false;
  return true;
}

type Cmp = (a: JobRow, b: JobRow) => number;
const STAGE_ORDER: Stage[] = ["offer", "interview", "applied", "interested", "new", "rejected", "discarded"];

/** Compare nullable values; nulls always last (like NULLS LAST in both directions). */
function by<T extends string | number>(get: (r: JobRow) => T | null | undefined, dir: number): Cmp {
  return (a, b) => {
    const x = get(a);
    const y = get(b);
    if (x == null || x === "") return y == null || y === "" ? 0 : 1;
    if (y == null || y === "") return -1;
    return (x < y ? -1 : x > y ? 1 : 0) * dir;
  };
}

const chain =
  (...cs: Cmp[]): Cmp =>
  (a, b) => {
    for (const c of cs) {
      const n = c(a, b);
      if (n) return n;
    }
    return 0;
  };

const lowerCompany = (r: JobRow) => r.company.toLowerCase();

function comparator(sort: SortKey, dir: "asc" | "desc"): Cmp {
  const d = dir === "asc" ? 1 : -1;
  const company = by(lowerCompany, 1);
  switch (sort) {
    case "new":
      return chain(by((r) => r.first_seen, d), by((r) => r.opens_at, d), by((r) => r.id, d));
    case "company":
      return chain(by(lowerCompany, d), by((r) => r.title, 1));
    case "category":
      return chain(by((r) => r.category, d), company);
    case "type":
      return chain(by((r) => r.job_type, d), company);
    case "country":
      return chain(by((r) => r.countries[0], d), company);
    case "start":
      return chain(by((r) => r.start_month, d), company);
    case "opens":
      return chain(by((r) => r.opens_at, d), by((r) => r.id, -1));
    case "closes":
      return chain(by((r) => r.closes_at, d), company);
    case "stage":
      return chain(by((r) => STAGE_ORDER.indexOf(r.stage), d), company);
  }
}

export function filterJobs(rows: JobRow[], f: JobFilters, ctx: Ctx) {
  return rows.filter((r) => matches(r, f, ctx)).sort(comparator(f.sort, f.dir));
}

export function stageCounts(rows: JobRow[], f: JobFilters, ctx: Ctx): Record<Stage, number> {
  const out = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  for (const r of rows) if (matches(r, f, ctx, { ignoreStage: true })) out[r.stage]++;
  return out;
}

/** Countries with open roles (for the filter), most roles first. */
export function countryOptions(rows: JobRow[]) {
  const n = new Map<string, number>();
  for (const r of rows) if (r.is_open) for (const c of r.countries) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n].map(([country, n]) => ({ country, n })).sort((a, b) => b.n - a.n || a.country.localeCompare(b.country));
}

/** Start buckets among open roles, in calendar order (for the filter). */
export function startOptions(rows: JobRow[]) {
  const n = new Map<string, number>();
  for (const r of rows) if (r.is_open) n.set(startBucket(r), (n.get(startBucket(r)) ?? 0) + 1);
  const rank = (k: string) => {
    if (k === "immediate") return "0";
    if (k === "unknown") return "9";
    const y = k.match(/\d{4}/)?.[0] ?? "9999";
    const sub = k.startsWith("spring") ? "Q1z" : k.startsWith("summer") ? "Q2z" : k.startsWith("year") ? "Q5" : k.slice(5);
    return `1${y}${sub}`;
  };
  return [...n].map(([key, n]) => ({ key, n })).sort((a, b) => rank(a.key).localeCompare(rank(b.key)));
}

/** Open, not hidden roles per tracker (sidebar). */
export function trackerCounts(rows: JobRow[], ctx: Ctx) {
  const by = Object.fromEntries(SOURCES.map((s) => [s, { open: 0, fresh: 0 }])) as Record<SourceId, { open: number; fresh: number }>;
  const all = { open: 0, fresh: 0 };
  for (const r of rows) {
    if (!r.is_open || isHidden(r, ctx.local)) continue;
    all.open++;
    if (r.is_new) all.fresh++;
    for (const s of r.live_sources) {
      by[s].open++;
      if (r.is_new) by[s].fresh++;
    }
  }
  return { all, sources: SOURCES.map((s) => ({ source: s, ...by[s] })) };
}

// ------------------------------------------------------------------ today

const PRIMARY_ORDER = ["trackr_uk", "trackr_de", "emergers_ib", "emergers_pe", "trakvia"];

export function todayData(rows: JobRow[], tracked: JobRow[], ctx: Ctx) {
  const visible = rows.filter((r) => !isHidden(r, ctx.local));
  const todo = (r: JobRow) => r.stage === "new" || r.stage === "interested";
  const closingWithin = (days: number) =>
    visible.filter((r) => r.is_open && r.closes_at && r.closes_at <= addDays(ctx.today, days) && todo(r));
  const closing = closingWithin(10).sort(chain(by((r) => r.closes_at, 1), by(lowerCompany, 1)));
  const followUps = tracked
    .filter((r) => r.follow_up && r.follow_up <= addDays(ctx.today, 7) && !["rejected", "discarded", "offer"].includes(r.stage))
    .sort(by((r) => r.follow_up, 1));
  const fresh = visible
    .filter((r) => r.is_new && r.is_open)
    .sort(chain(by((r) => PRIMARY_ORDER.indexOf(r.primary_source), 1), by((r) => r.opens_at, -1)));
  return {
    closing: closing.slice(0, 15),
    followUps: followUps.slice(0, 20),
    fresh: fresh.slice(0, 15),
    counts: {
      fresh: fresh.length,
      closing7: closingWithin(7).length,
      active: tracked.filter((r) => ["applied", "interview", "offer"].includes(r.stage)).length,
      interviews: tracked.filter((r) => r.stage === "interview").length,
    },
  };
}

// ----------------------------------------------------------- applications

const PIPELINE: Stage[] = ["interested", "applied", "interview", "offer", "rejected"];

export function pipeline(tracked: JobRow[], local: LocalData) {
  const upd = (r: JobRow) => local.apps[String(r.id)]?.updated_at ?? "";
  return tracked
    .filter((r) => PIPELINE.includes(r.stage))
    .sort(chain(by((r) => r.follow_up, 1), by((r) => r.closes_at, 1), by(upd, -1)));
}

export function checklistDone(r: JobRow) {
  return CHECKLIST.filter((c) => r.checklist?.[c.key]).length;
}

export function applicationStats(tracked: JobRow[], local: LocalData, today = zurichToday()) {
  let sent = 0;
  let responded = 0;
  let interviews = 0;
  let offers = 0;
  let rejected = 0;
  let waiting = 0;
  let daysSum = 0;
  let daysN = 0;
  const cats = new Map<string, { sent: number; interviews: number }>();
  const weekly = new Map<string, number>();

  for (const r of tracked) {
    const a = local.apps[String(r.id)];
    if (!a) continue;
    const isSent = a.applied_at !== null || ["applied", "interview", "offer", "rejected"].includes(a.stage);
    if (!isSent) continue;
    const at = (s: Stage[]) => a.events.filter((e) => s.includes(e.stage)).map((e) => e.at).sort()[0] ?? null;
    const appliedEv = at(["applied"]);
    const respAt = at(["interview", "offer", "rejected"]);
    const gotInterview = a.stage === "interview" || a.stage === "offer" || a.events.some((e) => e.stage === "interview" || e.stage === "offer");
    const gotOffer = a.stage === "offer" || a.events.some((e) => e.stage === "offer");

    sent++;
    if (["interview", "offer", "rejected"].includes(a.stage) || respAt) responded++;
    if (gotInterview) interviews++;
    if (gotOffer) offers++;
    if (a.stage === "rejected") rejected++;
    if (a.stage === "applied") waiting++;
    const from = a.applied_at ?? appliedEv;
    if (respAt && from && respAt >= from) {
      daysSum += (new Date(respAt).getTime() - new Date(from).getTime()) / 86400000;
      daysN++;
    }
    const c = cats.get(r.category) ?? { sent: 0, interviews: 0 };
    c.sent++;
    if (gotInterview) c.interviews++;
    cats.set(r.category, c);
    const day = zurichDay(a.applied_at);
    if (day) weekly.set(mondayOf(day), (weekly.get(mondayOf(day)) ?? 0) + 1);
  }

  // the last 8 weeks (Mondays)
  const thisMonday = mondayOf(today);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const week = addDays(thisMonday, -(7 - i) * 7);
    return { week, n: weekly.get(week) ?? 0 };
  });
  const byCat = [...cats]
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.sent - a.sent || a.category.localeCompare(b.category))
    .slice(0, 8);
  return {
    totals: { sent, responded, interviews, offers, rejected, waiting, avg_days: daysN ? daysSum / daysN : null },
    weeks,
    byCat,
  };
}

