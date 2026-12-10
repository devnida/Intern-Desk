import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { q } from "./db";
import { encodeCatalog, type CatalogCompany, type CatalogJob, type SyncInfo, type WireCatalog } from "./catalog";
import type { SourceId } from "./meta";

// Everything here is public and the same for every visitor, so it is cached and only re-read
// from the database when the daily sync revalidates the "catalog" tag (or after an hour).
// Never select companies.notes: in a database shared with the private app it holds personal notes.

/** Closed roles stay in the catalog this long (so "Closed" filters and recent history still work). */
export const CLOSED_DAYS = 120;

/** Links come from third-party trackers: only http(s) ones may reach an href. */
const web = (col: string) => `CASE WHEN ${col} ~* '^https?://' THEN ${col} END`;

const JOB_COLS = `j.id, j.title, j.company, j.company_id, j.locations, j.countries, j.category, j.subcategory, j.job_type,
  j.start_period, j.start_month, j.start_estimated, j.opens_at, j.closes_at, j.rolling,
  COALESCE(${web("j.apply_url")}, ${web("c.careers_url")}) AS apply_url, j.requirements, j.first_seen, j.closed_at, j.initial, j.primary_source,
  COALESCE((SELECT array_agg(DISTINCT l.source) FROM listings l WHERE l.job_id = j.id), '{}') AS sources,
  COALESCE((SELECT array_agg(DISTINCT l.source) FROM listings l WHERE l.job_id = j.id AND l.gone_at IS NULL AND NOT l.source_closed), '{}') AS live_sources`;

const COMPANY_COLS = `c.id, c.name, c.tier, c.hr_email, ${web("c.careers_url")} AS careers_url, ${web("c.website")} AS website, c.sources`;

async function syncInfo(): Promise<SyncInfo> {
  const [kv, failing] = await Promise.all([
    q<{ key: string; value: string; stale: boolean }>(
      `SELECT key, value, (value::timestamptz < now() - interval '36 hours') AS stale FROM kv WHERE key IN ('sync_started','sync_finished')`,
    ),
    q<{ source: string; ok: boolean }>(`SELECT DISTINCT ON (source) source, ok FROM sync_runs ORDER BY source, id DESC`),
  ]);
  const kvm = Object.fromEntries(kv.map((r) => [r.key, r.value]));
  return {
    stale: !kv.some((r) => r.key === "sync_finished" && !r.stale),
    finished: kvm.sync_finished ?? null,
    started: kvm.sync_started ?? null,
    failing: failing.filter((f) => !f.ok).map((f) => f.source),
  };
}

/** Start of the latest full sync: roles first seen since then are "new". */
async function newSince(): Promise<string> {
  const rows = await q<{ value: string }>(
    `SELECT value FROM kv WHERE key IN ('new_since', 'sync_started') ORDER BY (key = 'new_since') DESC LIMIT 1`,
  );
  const d = rows[0]?.value ? new Date(rows[0].value) : null;
  // whole seconds, like the timestamps in the catalog
  return d && !Number.isNaN(d.getTime()) ? new Date(Math.floor(d.getTime() / 1000) * 1000).toISOString() : "9999-01-01T00:00:00.000Z";
}

/** Every open role (plus recently closed ones) and every company: the whole public dataset, compacted. */
export async function getCatalog(): Promise<WireCatalog> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const [jobs, companies, since, sync] = await Promise.all([
    q<CatalogJob>(
      `SELECT ${JOB_COLS} FROM jobs j LEFT JOIN companies c ON c.id = j.company_id
       WHERE j.closed_at IS NULL OR j.closed_at > now() - make_interval(days => $1)
       ORDER BY j.id`,
      [CLOSED_DAYS],
    ),
    q<CatalogCompany>(
      `SELECT ${COMPANY_COLS}, (SELECT COUNT(*)::int FROM jobs j WHERE j.company_id = c.id) AS total_roles
       FROM companies c ORDER BY c.id`,
    ),
    newSince(),
    syncInfo(),
  ]);
  return encodeCatalog({ generated_at: new Date().toISOString(), new_since: since, closed_days: CLOSED_DAYS, sync, jobs, companies });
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

/** One role with its listings, also when it is too old for the catalog. */
export async function getJob(id: number) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const rows = await q<CatalogJob & { note: string | null; last_seen: string }>(
    `SELECT ${JOB_COLS}, j.note, j.last_seen FROM jobs j LEFT JOIN companies c ON c.id = j.company_id WHERE j.id = $1`,
    [id],
  );
  if (!rows[0]) return null;
  const [listings, company, since] = await Promise.all([
    q<Listing>(`SELECT source, ext_id, ${web("apply_url")} AS apply_url, ${web("source_url")} AS source_url, source_closed, first_seen, last_seen, gone_at FROM listings WHERE job_id = $1 ORDER BY first_seen`, [id]),
    rows[0].company_id ? q<CatalogCompany>(`SELECT ${COMPANY_COLS}, 0 AS total_roles FROM companies c WHERE c.id = $1`, [rows[0].company_id]) : Promise.resolve([]),
    newSince(),
  ]);
  return { job: rows[0], listings, company: company[0] ?? null, newSince: since };
}

/** A company with all its roles, also the old ones. */
export async function getCompany(id: number) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const company = await q<CatalogCompany>(`SELECT ${COMPANY_COLS}, 0 AS total_roles FROM companies c WHERE c.id = $1`, [id]);
  if (!company[0]) return null;
  const [jobs, since] = await Promise.all([
    q<CatalogJob>(`SELECT ${JOB_COLS} FROM jobs j LEFT JOIN companies c ON c.id = j.company_id WHERE j.company_id = $1 ORDER BY j.first_seen DESC`, [id]),
    newSince(),
  ]);
  return { company: { ...company[0], total_roles: jobs.length }, jobs, newSince: since };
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
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const [runs, counts, sync] = await Promise.all([
    q<SyncRun>(
      `SELECT id, source, started_at, finished_at, ok, complete, fetched, new_jobs, gone, info, error
       FROM (SELECT *, row_number() OVER (PARTITION BY source ORDER BY id DESC) AS rn FROM sync_runs) r WHERE rn <= 10 ORDER BY id DESC`,
    ),
    q<{ source: string; open: number; total: number; closed: number }>(
      `SELECT l.source, COUNT(DISTINCT j.id) FILTER (WHERE j.closed_at IS NULL AND (j.closes_at IS NULL OR j.closes_at >= (now() AT TIME ZONE 'Europe/Zurich')::date))::int AS open,
              COUNT(DISTINCT j.id)::int AS total, COUNT(DISTINCT j.id) FILTER (WHERE j.closed_at IS NOT NULL)::int AS closed
       FROM listings l JOIN jobs j ON j.id = l.job_id GROUP BY l.source`,
    ),
    syncInfo(),
  ]);
  return {
    runs,
    counts: Object.fromEntries(counts.map((c) => [c.source, c])) as Record<string, { open: number; total: number; closed: number }>,
    sync,
  };
}
