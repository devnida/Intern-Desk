import "server-only";
import { q } from "./db";
import { SOURCES, STAGES, isStage, type Requirements, type SourceId, type Stage } from "./meta";
import type { JobFilters, SortKey } from "./filters";

export type JobRow = {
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
  is_new: boolean;
  is_open: boolean;
  status: JobStatus;
  sources: string;
  stage: Stage;
  follow_up: string | null;
  applied_at: string | null;
  has_notes: boolean;
  checklist: Record<string, boolean>;
};

export const PAGE_SIZE = 25;

/** "Today" in Zurich, whatever the database time zone is (Neon defaults to UTC). */
export const TODAY = `((now() AT TIME ZONE 'Europe/Zurich')::date)`;

/**
 * The internship should already have started: the start month is more than 2 months ago
 * (a year-only start such as "2026" only once that year is over). Trackers often keep such
 * postings online long after the start, so they don't count as open.
 */
const START_PASSED = `(j.start_month IS NOT NULL AND COALESCE(j.start_period, '') <> 'Immediate' AND CASE
  WHEN j.start_period ~ '^[0-9]{4}$' THEN j.start_period::int < EXTRACT(YEAR FROM ${TODAY})
  ELSE j.start_month < to_char(${TODAY} - interval '2 months', 'YYYY-MM') END)`;

/** Open = still listed by a tracker, deadline not passed, start not long gone. */
export const OPEN = `(j.closed_at IS NULL AND (j.closes_at IS NULL OR j.closes_at >= ${TODAY}) AND NOT ${START_PASSED})`;

export type JobStatus = "open" | "closed" | "deadline" | "start_passed";
const STATUS = `(CASE WHEN j.closed_at IS NOT NULL THEN 'closed' WHEN j.closes_at < ${TODAY} THEN 'deadline'
  WHEN ${START_PASSED} THEN 'start_passed' ELSE 'open' END)`;

const BASE = `
  FROM jobs j
  LEFT JOIN applications a ON a.job_id = j.id
  LEFT JOIN companies c ON c.id = j.company_id`;

const NOT_HIDDEN = `(COALESCE(a.stage, 'new') <> 'new'
  OR (NOT EXISTS (SELECT 1 FROM hidden h WHERE h.kind = 'company' AND h.value = c.key)
      AND NOT EXISTS (SELECT 1 FROM hidden h WHERE h.kind = 'category' AND h.value = j.category)))`;

function select(newSinceParam: string) {
  return `
  SELECT j.id, j.title, j.company, j.company_id, j.locations, j.countries, j.category, j.subcategory, j.job_type,
         j.start_period, j.start_month, j.start_estimated, j.opens_at, j.closes_at, j.rolling, COALESCE(j.apply_url, c.careers_url) AS apply_url, j.requirements, j.first_seen,
         j.closed_at, (NOT j.initial AND j.first_seen >= ${newSinceParam}::timestamptz) AS is_new, ${OPEN} AS is_open, ${STATUS} AS status,
         (SELECT string_agg(DISTINCT l.source, ',') FROM listings l WHERE l.job_id = j.id) AS sources,
         COALESCE(a.stage, 'new') AS stage, a.follow_up, to_char(a.applied_at AT TIME ZONE 'Europe/Zurich', 'YYYY-MM-DD') AS applied_at, (COALESCE(a.notes, '') <> '') AS has_notes,
         COALESCE(a.checklist, '{}'::jsonb) AS checklist`;
}

/** Start of the latest sync: roles first seen since then are "new". */
export async function newSince(): Promise<string> {
  const rows = await q<{ value: string }>(
    `SELECT value FROM kv WHERE key IN ('new_since', 'sync_started') ORDER BY (key = 'new_since') DESC LIMIT 1`,
  );
  return rows[0]?.value ?? "9999-01-01T00:00:00Z";
}

/** Start period bucket for the filter: quarter of the first start month, with Summer/Spring/year-only kept apart. */
const START_BUCKET = `(CASE
  WHEN j.start_period IS NULL OR j.start_month IS NULL THEN 'unknown'
  WHEN j.start_period = 'Immediate' THEN 'immediate'
  WHEN j.start_period ILIKE 'summer%' THEN 'summer-' || left(j.start_month, 4)
  WHEN j.start_period ILIKE 'spring%' THEN 'spring-' || left(j.start_month, 4)
  WHEN j.start_period ~ '^[0-9]{4}$' THEN 'year-' || j.start_period
  ELSE left(j.start_month, 4) || '-Q' || ((substr(j.start_month, 6, 2)::int - 1) / 3 + 1)
END)`;

/** Start buckets among open roles, in calendar order (for the filter). */
export async function startOptions(): Promise<{ key: string; n: number }[]> {
  const rows = await q<{ key: string; n: number }>(`SELECT ${START_BUCKET} AS key, COUNT(*)::int AS n FROM jobs j WHERE ${OPEN} GROUP BY 1`);
  const rank = (k: string) => {
    if (k === "immediate") return "0";
    if (k === "unknown") return "9";
    const y = k.match(/\d{4}/)?.[0] ?? "9999";
    const sub = k.startsWith("spring") ? "Q1z" : k.startsWith("summer") ? "Q2z" : k.startsWith("year") ? "Q5" : k.slice(5);
    return `1${y}${sub}`;
  };
  return rows.sort((a, b) => rank(a.key).localeCompare(rank(b.key)));
}

class Params {
  list: unknown[] = [];
  add(v: unknown) {
    this.list.push(v);
    return `$${this.list.length}`;
  }
}

function where(f: JobFilters, p: Params, since: string, opts: { ignoreStage?: boolean } = {}) {
  const c: string[] = [];
  if (f.src) c.push(`EXISTS (SELECT 1 FROM listings l WHERE l.job_id = j.id AND l.source = ${p.add(f.src)} AND l.gone_at IS NULL AND NOT l.source_closed)`);
  if (f.closes) c.push(`j.closes_at <= ${TODAY} + ${p.add(f.closes)}::int`);
  if (f.q) {
    const like = p.add(`%${f.q}%`);
    c.push(`(j.title ILIKE ${like} OR j.company ILIKE ${like} OR array_to_string(j.locations, ' ') ILIKE ${like})`);
  }
  if (f.cat) c.push(`j.category = ${p.add(f.cat)}`);
  if (f.type) c.push(`j.job_type = ${p.add(f.type)}`);
  if (f.country) c.push(`${p.add(f.country)} = ANY(j.countries)`);
  if (f.start.length) c.push(`${START_BUCKET} = ANY(${p.add(f.start)}::text[])`);
  if (f.status === "open") c.push(OPEN);
  if (f.status === "closed") c.push(`NOT ${OPEN}`);
  if (f.fresh === "sync") c.push(`NOT j.initial AND j.first_seen >= ${p.add(since)}`);
  if (f.fresh === "3" || f.fresh === "7") c.push(`NOT j.initial AND j.first_seen >= now() - ${p.add(`${f.fresh} days`)}::interval`);
  if (!opts.ignoreStage) {
    if (f.stage === "active") c.push(`a.stage IN ('interested','applied','interview','offer')`);
    else if (f.stage === "todo") c.push(`COALESCE(a.stage, 'new') IN ('new','interested')`);
    else if (f.stage !== "all") c.push(`COALESCE(a.stage, 'new') = ${p.add(f.stage)}`);
  }
  if (!f.hidden) c.push(NOT_HIDDEN);
  return c.length ? ` WHERE ${c.join(" AND ")}` : "";
}

const ORDER: Record<SortKey, string> = {
  new: "j.first_seen {d}, j.opens_at {d} NULLS LAST, j.id {d}",
  company: "lower(j.company) {d}, j.title",
  category: "j.category {d}, lower(j.company)",
  type: "j.job_type {d}, lower(j.company)",
  country: "j.countries[1] {d} NULLS LAST, lower(j.company)",
  start: "j.start_month {d} NULLS LAST, lower(j.company)",
  opens: "j.opens_at {d} NULLS LAST, j.id DESC",
  closes: "j.closes_at {d} NULLS LAST, lower(j.company)",
  stage: `array_position(ARRAY['offer','interview','applied','interested','new','rejected','discarded'], COALESCE(a.stage,'new')) {d}, lower(j.company)`,
};

export async function listJobs(f: JobFilters, opts: { limit?: number; offset?: number } = {}) {
  const since = await newSince();
  const p = new Params();
  const sinceP = p.add(since);
  const w = where(f, p, since);
  const pc = new Params(); // count query: without the "new since" select parameter
  const wc = where(f, pc, since);
  const order = ORDER[f.sort].replaceAll("{d}", f.dir.toUpperCase());
  const limit = opts.limit ?? PAGE_SIZE;
  const offset = opts.offset ?? (f.page - 1) * PAGE_SIZE;
  const [rows, count] = await Promise.all([
    q<JobRow>(`${select(sinceP)} ${BASE} ${w} ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`, p.list),
    q<{ n: number }>(`SELECT COUNT(*)::int AS n ${BASE} ${wc}`, pc.list),
  ]);
  return { rows, total: count[0].n };
}

export async function stageCounts(f: JobFilters): Promise<Record<Stage, number>> {
  const since = await newSince();
  const p = new Params();
  const w = where(f, p, since, { ignoreStage: true });
  const rows = await q<{ stage: string; n: number }>(`SELECT COALESCE(a.stage,'new') AS stage, COUNT(*)::int AS n ${BASE} ${w} GROUP BY 1`, p.list);
  const out = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  for (const r of rows) if (isStage(r.stage)) out[r.stage] = r.n;
  return out;
}

/** Countries with open roles (for the filter). */
export async function countryOptions(): Promise<{ country: string; n: number }[]> {
  return q(`SELECT unnest(j.countries) AS country, COUNT(*)::int AS n FROM jobs j WHERE ${OPEN} GROUP BY 1 ORDER BY 2 DESC, 1`);
}

/** Open roles per tracker for the sidebar. */
export async function trackerCounts() {
  const since = await newSince();
  const rows = await q<{ source: string; open: number; fresh: number }>(
    `SELECT l.source, COUNT(DISTINCT j.id)::int AS open,
            COUNT(DISTINCT j.id) FILTER (WHERE NOT j.initial AND j.first_seen >= $1)::int AS fresh
     ${BASE} JOIN listings l ON l.job_id = j.id AND l.gone_at IS NULL AND NOT l.source_closed
     WHERE ${OPEN} AND ${NOT_HIDDEN} GROUP BY l.source`,
    [since],
  );
  const total = await q<{ open: number; fresh: number }>(
    `SELECT COUNT(*)::int AS open, COUNT(*) FILTER (WHERE NOT j.initial AND j.first_seen >= $1)::int AS fresh
     ${BASE} WHERE ${OPEN} AND ${NOT_HIDDEN}`,
    [since],
  );
  const by = Object.fromEntries(rows.map((r) => [r.source, { open: r.open, fresh: r.fresh }]));
  return {
    all: total[0] ?? { open: 0, fresh: 0 },
    sources: SOURCES.map((s) => ({ source: s, open: by[s]?.open ?? 0, fresh: by[s]?.fresh ?? 0 })),
  };
}

export type Listing = {
  source: SourceId;
  ext_id: string;
  apply_url: string | null;
  source_url: string | null;
  source_closed: boolean;
  first_seen: string;
  last_seen: string;
  gone_at: string | null;
};

export async function getJob(id: number) {
  const since = await newSince();
  const rows = await q<
    JobRow & { note: string | null; notes: string | null; contact: string | null; updated_at: string | null; last_seen: string; company_key: string | null }
  >(`${select("$2")}, j.note, j.last_seen, a.notes, a.contact, a.updated_at, c.key AS company_key ${BASE} WHERE j.id = $1`, [id, since]);
  if (!rows[0]) return null;
  const [listings, events, company] = await Promise.all([
    q<Listing>(`SELECT source, ext_id, apply_url, source_url, source_closed, first_seen, last_seen, gone_at FROM listings WHERE job_id = $1 ORDER BY first_seen`, [id]),
    q<{ stage: Stage; at: string }>(`SELECT stage, at FROM stage_events WHERE job_id = $1 ORDER BY at`, [id]),
    rows[0].company_id ? getCompanyInfo(rows[0].company_id) : Promise.resolve(null),
  ]);
  return { ...rows[0], listings, events, companyInfo: company };
}

async function getCompanyInfo(id: number) {
  const rows = await q<CompanyRow>(`SELECT id, key, name, tier, website, careers_url, hr_email, notes, sources FROM companies WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function pipelineJobs(): Promise<JobRow[]> {
  const since = await newSince();
  return q<JobRow>(
    `${select("$1")} ${BASE} WHERE a.stage IN ('interested','applied','interview','offer','rejected')
     ORDER BY a.follow_up ASC NULLS LAST, j.closes_at ASC NULLS LAST, a.updated_at DESC`,
    [since],
  );
}

export async function todayData() {
  const since = await newSince();
  const [closing, followUps, fresh, counts] = await Promise.all([
    q<JobRow>(
      `${select("$1")} ${BASE} WHERE ${OPEN} AND j.closes_at <= ${TODAY} + 10 AND COALESCE(a.stage,'new') IN ('new','interested')
       AND ${NOT_HIDDEN} ORDER BY j.closes_at ASC, lower(j.company) LIMIT 15`,
      [since],
    ),
    q<JobRow>(
      `${select("$1")} ${BASE} WHERE a.follow_up IS NOT NULL AND a.follow_up <= ${TODAY} + 7
       AND a.stage NOT IN ('rejected','discarded','offer') ORDER BY a.follow_up ASC LIMIT 20`,
      [since],
    ),
    q<JobRow>(
      `${select("$1")} ${BASE} WHERE NOT j.initial AND j.first_seen >= $1 AND ${OPEN} AND ${NOT_HIDDEN}
       ORDER BY array_position(ARRAY['trackr_uk','trackr_de','emergers_ib','emergers_pe','trakvia'], j.primary_source), j.opens_at DESC NULLS LAST
       LIMIT 15`,
      [since],
    ),
    q<{ fresh: number; closing7: number; active: number; interviews: number }>(
      `SELECT
        (SELECT COUNT(*)::int ${BASE} WHERE NOT j.initial AND j.first_seen >= $1 AND ${OPEN} AND ${NOT_HIDDEN}) AS fresh,
        (SELECT COUNT(*)::int ${BASE} WHERE ${OPEN} AND j.closes_at <= ${TODAY} + 7 AND COALESCE(a.stage,'new') IN ('new','interested') AND ${NOT_HIDDEN}) AS closing7,
        (SELECT COUNT(*)::int FROM applications WHERE stage IN ('applied','interview','offer')) AS active,
        (SELECT COUNT(*)::int FROM applications WHERE stage = 'interview') AS interviews`,
      [since],
    ),
  ]);
  return { closing, followUps, fresh, counts: counts[0], since };
}

// ------------------------------------------------------------ statistics

export async function applicationStats() {
  const SENT = `(a.applied_at IS NOT NULL OR a.stage IN ('applied','interview','offer','rejected'))`;
  const EV = `ev AS (
    SELECT job_id,
      min(at) FILTER (WHERE stage = 'applied') AS applied_ev,
      min(at) FILTER (WHERE stage IN ('interview','offer','rejected')) AS resp_at,
      bool_or(stage IN ('interview','offer')) AS got_interview,
      bool_or(stage = 'offer') AS got_offer
    FROM stage_events GROUP BY job_id)`;
  const [totals, weekly, byCat] = await Promise.all([
    q<{ sent: number; responded: number; interviews: number; offers: number; rejected: number; avg_days: number | null; waiting: number }>(
      `WITH ${EV}
       SELECT COUNT(*)::int AS sent,
         COUNT(*) FILTER (WHERE a.stage IN ('interview','offer','rejected') OR ev.resp_at IS NOT NULL)::int AS responded,
         COUNT(*) FILTER (WHERE a.stage IN ('interview','offer') OR ev.got_interview)::int AS interviews,
         COUNT(*) FILTER (WHERE a.stage = 'offer' OR ev.got_offer)::int AS offers,
         COUNT(*) FILTER (WHERE a.stage = 'rejected')::int AS rejected,
         COUNT(*) FILTER (WHERE a.stage = 'applied')::int AS waiting,
         (AVG(EXTRACT(EPOCH FROM (ev.resp_at - COALESCE(a.applied_at, ev.applied_ev))) / 86400)
            FILTER (WHERE ev.resp_at IS NOT NULL AND ev.resp_at >= COALESCE(a.applied_at, ev.applied_ev)))::float AS avg_days
       FROM applications a LEFT JOIN ev ON ev.job_id = a.job_id WHERE ${SENT}`,
    ),
    q<{ week: string; n: number }>(
      `SELECT to_char(date_trunc('week', a.applied_at AT TIME ZONE 'Europe/Zurich'), 'YYYY-MM-DD') AS week, COUNT(*)::int AS n
       FROM applications a WHERE (a.applied_at AT TIME ZONE 'Europe/Zurich') >= date_trunc('week', now() AT TIME ZONE 'Europe/Zurich') - interval '7 weeks'
       GROUP BY 1 ORDER BY 1`,
    ),
    q<{ category: string; sent: number; interviews: number }>(
      `WITH ${EV}
       SELECT j.category, COUNT(*)::int AS sent,
         COUNT(*) FILTER (WHERE a.stage IN ('interview','offer') OR ev.got_interview)::int AS interviews
       FROM applications a JOIN jobs j ON j.id = a.job_id LEFT JOIN ev ON ev.job_id = a.job_id
       WHERE ${SENT} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8`,
    ),
  ]);
  // fill the last 8 weeks (Mondays)
  const weeks: { week: string; n: number }[] = [];
  const now = new Date();
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)));
  for (let i = 7; i >= 0; i--) {
    const d = new Date(monday.getTime() - i * 7 * 86400000).toISOString().slice(0, 10);
    weeks.push({ week: d, n: weekly.find((w) => w.week === d)?.n ?? 0 });
  }
  return { totals: totals[0], weeks, byCat };
}

// ------------------------------------------------------------- companies

export type CompanyRow = {
  id: number;
  key: string;
  name: string;
  tier: string | null;
  website: string | null;
  careers_url: string | null;
  hr_email: string | null;
  notes: string | null;
  sources: string[];
};

export const COMPANY_PAGE = 40;

export async function listCompanies(opts: { q: string; open: boolean; src: string; page: number }) {
  const p = new Params();
  const c: string[] = [];
  if (opts.q) c.push(`c.name ILIKE ${p.add(`%${opts.q}%`)}`);
  if (opts.src) c.push(`${p.add(opts.src)} = ANY(c.sources)`);
  const w = c.length ? `WHERE ${c.join(" AND ")}` : "";
  const having = opts.open ? `HAVING COUNT(j.id) FILTER (WHERE ${OPEN}) > 0` : "";
  const inner = `
    SELECT c.id, c.name, c.tier, c.hr_email, c.careers_url, c.website, c.sources,
      COUNT(j.id) FILTER (WHERE ${OPEN})::int AS open_roles, COUNT(j.id)::int AS total_roles,
      COUNT(a.job_id) FILTER (WHERE a.stage IN ('applied','interview','offer','rejected'))::int AS applied,
      COUNT(a.job_id) FILTER (WHERE a.stage IN ('interested'))::int AS interested,
      (SELECT 1 FROM hidden h WHERE h.kind = 'company' AND h.value = c.key) IS NOT NULL AS hidden
    FROM companies c LEFT JOIN jobs j ON j.company_id = c.id LEFT JOIN applications a ON a.job_id = j.id
    ${w} GROUP BY c.id ${having}`;
  const [rows, count] = await Promise.all([
    q<{
      id: number;
      name: string;
      tier: string | null;
      hr_email: string | null;
      careers_url: string | null;
      website: string | null;
      sources: string[];
      open_roles: number;
      total_roles: number;
      applied: number;
      interested: number;
      hidden: boolean;
    }>(`${inner} ORDER BY (COUNT(a.job_id) > 0) DESC, open_roles DESC, lower(c.name) LIMIT ${COMPANY_PAGE} OFFSET ${(opts.page - 1) * COMPANY_PAGE}`, p.list),
    q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM (${inner}) x`, p.list),
  ]);
  return { rows, total: count[0].n };
}

export async function getCompany(id: number) {
  const company = await getCompanyInfo(id);
  if (!company) return null;
  const since = await newSince();
  const [jobs, hidden] = await Promise.all([
    q<JobRow>(`${select("$2")} ${BASE} WHERE j.company_id = $1 ORDER BY ${OPEN} DESC, j.first_seen DESC`, [id, since]),
    q(`SELECT 1 FROM hidden WHERE kind = 'company' AND value = $1`, [company.key]),
  ]);
  return { company, jobs, hidden: hidden.length > 0 };
}

// --------------------------------------------------------------- trackers

export type SyncRun = {
  id: number;
  source: string;
  started_at: string;
  finished_at: string | null;
  ok: boolean;
  complete: boolean;
  fetched: number;
  new_jobs: number;
  gone: number;
  info: string | null;
  error: string | null;
};

export async function trackersData() {
  const [runs, counts, kv] = await Promise.all([
    q<SyncRun>(`SELECT * FROM (SELECT *, row_number() OVER (PARTITION BY source ORDER BY id DESC) AS rn FROM sync_runs) r WHERE rn <= 10 ORDER BY id DESC`),
    q<{ source: string; open: number; total: number; closed: number }>(
      `SELECT l.source, COUNT(DISTINCT j.id) FILTER (WHERE ${OPEN})::int AS open, COUNT(DISTINCT j.id)::int AS total,
              COUNT(DISTINCT j.id) FILTER (WHERE j.closed_at IS NOT NULL)::int AS closed
       FROM listings l JOIN jobs j ON j.id = l.job_id GROUP BY l.source`,
    ),
    q<{ key: string; value: string }>(`SELECT key, value FROM kv WHERE key IN ('sync_started','sync_finished')`),
  ]);
  const kvm = Object.fromEntries(kv.map((r) => [r.key, r.value]));
  return {
    runs,
    counts: Object.fromEntries(counts.map((c) => [c.source, c])) as Record<string, { open: number; total: number; closed: number }>,
    syncStarted: kvm.sync_started ?? null,
    syncFinished: kvm.sync_finished ?? null,
  };
}

/** Last sync state for the header pill. */
export async function syncState() {
  const [kv, failing] = await Promise.all([
    q<{ key: string; value: string; stale: boolean }>(
      `SELECT key, value, (value::timestamptz < now() - interval '36 hours') AS stale FROM kv WHERE key IN ('sync_started','sync_finished')`,
    ),
    q<{ source: string }>(
      `SELECT DISTINCT ON (source) source, ok FROM sync_runs ORDER BY source, id DESC`,
    ) as Promise<{ source: string; ok?: boolean }[]>,
  ]);
  const kvm = Object.fromEntries(kv.map((r) => [r.key, r.value]));
  return {
    stale: !kv.some((r) => r.key === "sync_finished" && !r.stale),
    finished: kvm.sync_finished ?? null,
    started: kvm.sync_started ?? null,
    failing: failing.filter((f) => f.ok === false).map((f) => f.source),
  };
}

export async function hiddenItems() {
  return q<{ kind: "company" | "category"; value: string; label: string | null; created_at: string; company_id: number | null }>(
    `SELECT h.kind, h.value, h.label, h.created_at, c.id AS company_id
     FROM hidden h LEFT JOIN companies c ON h.kind = 'company' AND c.key = h.value ORDER BY h.kind, lower(COALESCE(h.label, h.value))`,
  );
}
