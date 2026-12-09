import type pg from "pg";
import type { SourceId } from "../src/lib/meta";
import { companyKey, titleKey, uniq } from "./taxonomy";
import type { CompanyInfo, Listing } from "./sources/types";

/** Lower = more trusted for descriptive fields (dates, category, apply link). */
const PRIORITY: Record<SourceId, number> = { trackr_uk: 1, trackr_de: 1, emergers_ib: 2, emergers_pe: 2, trakvia: 3 };

type JobRec = {
  id: number | null;
  dedup_key: string;
  primary_source: SourceId;
  company_id: number | null;
  company: string;
  title: string;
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
  requirements: unknown;
  note: string | null;
  initial: boolean;
  dirty?: boolean;
};

/**
 * Dedup key: company + title + first country. Trakvia rewrites titles ("Investment Intern – Q1 2027"),
 * so its original posting title (titleHint) is used: that is what the other trackers show.
 * A company that normalises to nothing can't be matched safely: the role keeps its own key.
 */
export function baseKey(l: Pick<Listing, "company" | "title" | "countries" | "source" | "extId" | "titleHint">) {
  const c = companyKey(l.company);
  if (!c) return `${l.source}:${l.extId}`;
  const t = l.source === "trakvia" && l.titleHint ? l.titleHint : l.title;
  return `${c}|${titleKey(t)}|${(l.countries[0] ?? "").toLowerCase()}`;
}

const chunk = <T>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

async function upsertCompanies(db: pg.Pool, source: SourceId, infos: CompanyInfo[]) {
  const byKey = new Map<string, CompanyInfo & { key: string }>();
  for (const c of infos) {
    const key = companyKey(c.name);
    if (!key) continue;
    const prev = byKey.get(key);
    byKey.set(key, {
      key,
      name: prev?.name ?? c.name,
      tier: c.tier ?? prev?.tier ?? null,
      website: c.website ?? prev?.website ?? null,
      careersUrl: c.careersUrl ?? prev?.careersUrl ?? null,
      hrEmail: c.hrEmail ?? prev?.hrEmail ?? null,
    });
  }
  const ids = new Map<string, number>();
  for (const part of chunk([...byKey.values()], 1000)) {
    const res = await db.query<{ id: number; key: string }>(
      `INSERT INTO companies (key, name, tier, website, careers_url, hr_email, sources)
       SELECT r.key, r.name, r.tier, r.website, r.careers_url, r.hr_email, ARRAY[$2::text]
       FROM json_to_recordset($1::json) AS r(key text, name text, tier text, website text, careers_url text, hr_email text)
       ON CONFLICT (key) DO UPDATE SET
         tier = COALESCE(EXCLUDED.tier, companies.tier),
         website = COALESCE(EXCLUDED.website, companies.website),
         careers_url = COALESCE(EXCLUDED.careers_url, companies.careers_url),
         hr_email = COALESCE(EXCLUDED.hr_email, companies.hr_email),
         sources = CASE WHEN $2 = ANY(companies.sources) THEN companies.sources ELSE companies.sources || $2::text END,
         updated_at = now()
       RETURNING id, key`,
      [
        JSON.stringify(
          part.map((c) => ({
            key: c.key,
            name: c.name,
            tier: c.tier ?? null,
            website: c.website ?? null,
            careers_url: c.careersUrl ?? null,
            hr_email: c.hrEmail ?? null,
          })),
        ),
        source,
      ],
    );
    for (const r of res.rows) ids.set(r.key, r.id);
  }
  return ids;
}

/** A start period stated by a tracker beats an estimated one; otherwise the more trusted source wins. */
function pickStart(job: JobRec, l: Listing, better: boolean) {
  const mine = { start_period: job.start_period, start_month: job.start_month, start_estimated: job.start_estimated };
  if (!l.startPeriod) return mine;
  const theirs = { start_period: l.startPeriod, start_month: l.startMonth, start_estimated: Boolean(l.startEstimated) };
  if (!job.start_period) return theirs;
  if (job.start_estimated !== theirs.start_estimated) return job.start_estimated ? theirs : mine;
  return better ? theirs : mine;
}

function applyListing(job: JobRec, l: Listing, companyId: number | null): JobRec {
  const better = l.source === job.primary_source || PRIORITY[l.source] < PRIORITY[job.primary_source];
  const pick = <T>(mine: T | null, theirs: T | null) => (better ? (theirs ?? mine) : (mine ?? theirs));
  const next: JobRec = {
    ...job,
    primary_source: better ? l.source : job.primary_source,
    company_id: job.company_id ?? companyId,
    locations: uniq([...job.locations, ...l.locations]),
    countries: uniq([...job.countries, ...l.countries]),
    category: better || job.category === "Other" ? l.category : job.category,
    subcategory: pick(job.subcategory, l.subcategory),
    job_type: better || job.job_type === "Other" ? l.jobType : job.job_type,
    ...pickStart(job, l, better),
    opens_at: pick(job.opens_at, l.opensAt),
    closes_at: pick(job.closes_at, l.closesAt),
    rolling: pick(job.rolling, l.rolling),
    apply_url: pick(job.apply_url, l.applyUrl),
    requirements: pick(job.requirements, l.requirements),
    note: pick(job.note, l.note),
  };
  next.dirty = JSON.stringify({ ...next, dirty: 0 }) !== JSON.stringify({ ...job, dirty: 0 });
  return next;
}

export type StoreResult = { fetched: number; newJobs: number; gone: number };

export async function storeSource(
  db: pg.Pool,
  source: SourceId,
  listings: Listing[],
  companies: CompanyInfo[],
  complete: boolean,
  runStart: Date,
): Promise<StoreResult> {
  // first successful run of a tracker = initial import, its roles are not "new"
  const prevOk = await db.query(`SELECT 1 FROM sync_runs WHERE source = $1 AND ok AND complete LIMIT 1`, [source]);
  const initial = prevOk.rowCount === 0;

  const companyIds = await upsertCompanies(db, source, [...companies, ...listings.map((l) => l.company_info ?? { name: l.company })]);

  // existing state
  const existingListings = new Map<string, number>(
    (await db.query<{ ext_id: string; job_id: number }>(`SELECT ext_id, job_id FROM listings WHERE source = $1`, [source])).rows.map(
      (r) => [r.ext_id, r.job_id],
    ),
  );
  const jobRows = (
    await db.query<JobRec & { sources: string[] | null }>(
      `SELECT j.id, j.dedup_key, j.primary_source, j.company_id, j.company, j.title, j.locations, j.countries, j.category,
              j.subcategory, j.job_type, j.start_period, j.start_month, j.start_estimated, to_char(j.opens_at,'YYYY-MM-DD') AS opens_at,
              to_char(j.closes_at,'YYYY-MM-DD') AS closes_at, j.rolling, j.apply_url, j.requirements, j.note, j.initial,
              (SELECT array_agg(l.source || ':' || l.ext_id) FROM listings l WHERE l.job_id = j.id) AS sources
       FROM jobs j`,
    )
  ).rows;
  const byKey = new Map<string, JobRec>();
  const byId = new Map<number, JobRec>();
  const sourcesOf = new Map<number, string[]>();
  for (const r of jobRows) {
    const { sources, ...job } = r;
    byKey.set(job.dedup_key, job);
    byId.set(job.id!, job);
    sourcesOf.set(job.id!, sources ?? []);
  }

  const touched = new Map<string, JobRec>(); // dedup_key -> job
  const listingJob = new Map<string, string>(); // ext_id -> dedup_key
  const extsOfKey = new Map<string, Set<string>>(); // dedup_key -> ext_ids of this source in this run
  const seen = new Set<string>();

  for (const l of listings) {
    if (seen.has(l.extId)) continue;
    seen.add(l.extId);
    const companyId = companyIds.get(companyKey(l.company)) ?? null;
    let job: JobRec | undefined;
    const knownJobId = existingListings.get(l.extId);
    if (knownJobId !== undefined) job = touched.get(byId.get(knownJobId)?.dedup_key ?? "") ?? byId.get(knownJobId);
    if (!job) {
      let key = baseKey(l);
      const candidate = touched.get(key) ?? byKey.get(key);
      // the same tracker listing two roles with the same title/company/country: keep them apart
      const sameSource =
        candidate &&
        ((candidate.id !== null && (sourcesOf.get(candidate.id) ?? []).some((s) => s.startsWith(`${source}:`) && s !== `${source}:${l.extId}`)) ||
          [...(extsOfKey.get(key) ?? [])].some((ext) => ext !== l.extId));
      if (sameSource) key = `${key}#${source}:${l.extId}`;
      job = touched.get(key) ?? byKey.get(key);
      if (!job) {
        job = {
          id: null,
          dedup_key: key,
          primary_source: l.source,
          company_id: companyId,
          company: l.company,
          title: l.title,
          locations: [],
          countries: [],
          category: l.category,
          subcategory: null,
          job_type: l.jobType,
          start_period: null,
          start_month: null,
          start_estimated: false,
          opens_at: null,
          closes_at: null,
          rolling: null,
          apply_url: null,
          requirements: null,
          note: null,
          initial,
        };
      }
    }
    const merged = applyListing(job, l, companyId);
    if (job.id === null) merged.dirty = true;
    touched.set(merged.dedup_key, merged);
    listingJob.set(l.extId, merged.dedup_key);
    if (!extsOfKey.has(merged.dedup_key)) extsOfKey.set(merged.dedup_key, new Set());
    extsOfKey.get(merged.dedup_key)!.add(l.extId);
  }

  // write jobs
  const toInsert = [...touched.values()].filter((j) => j.id === null);
  const toUpdate = [...touched.values()].filter((j) => j.id !== null && j.dirty);
  const cols = `dedup_key text, primary_source text, company_id int, company text, title text, locations text[], countries text[],
    category text, subcategory text, job_type text, start_period text, start_month text, start_estimated boolean, opens_at date, closes_at date,
    rolling boolean, apply_url text, requirements jsonb, note text, initial boolean`;
  const plain = (j: JobRec) => {
    const rest = { ...j };
    delete rest.dirty;
    return rest;
  };
  for (const part of chunk(toInsert, 500)) {
    const res = await db.query<{ id: number; dedup_key: string }>(
      `INSERT INTO jobs (dedup_key, primary_source, company_id, company, title, locations, countries, category, subcategory,
         job_type, start_period, start_month, start_estimated, opens_at, closes_at, rolling, apply_url, requirements, note, initial)
       SELECT dedup_key, primary_source, company_id, company, title, locations, countries, category, subcategory,
         job_type, start_period, start_month, start_estimated, opens_at, closes_at, rolling, apply_url, requirements, note, initial
       FROM json_to_recordset($1::json) AS r(${cols})
       ON CONFLICT (dedup_key) DO UPDATE SET dedup_key = EXCLUDED.dedup_key
       RETURNING id, dedup_key`,
      [JSON.stringify(part.map(plain))],
    );
    for (const r of res.rows) {
      const j = touched.get(r.dedup_key);
      if (j) j.id = r.id;
    }
  }
  for (const part of chunk(toUpdate, 500)) {
    await db.query(
      `UPDATE jobs j SET primary_source = r.primary_source, company_id = r.company_id, locations = r.locations,
         countries = r.countries, category = r.category, subcategory = r.subcategory, job_type = r.job_type,
         start_period = r.start_period, start_month = r.start_month, start_estimated = r.start_estimated, opens_at = r.opens_at, closes_at = r.closes_at,
         rolling = r.rolling, apply_url = r.apply_url, requirements = r.requirements, note = r.note
       FROM json_to_recordset($1::json) AS r(id int, ${cols})
       WHERE j.id = r.id`,
      [JSON.stringify(part.map(plain))],
    );
  }

  // write listings
  const unique = new Map(listings.map((l) => [l.extId, l]));
  const lrows = [...unique.values()]
    .map((l) => ({
      job_id: touched.get(listingJob.get(l.extId)!)?.id,
      ext_id: l.extId,
      apply_url: l.applyUrl,
      source_url: l.sourceUrl,
      source_closed: l.sourceClosed,
    }))
    .filter((r) => r.job_id);
  for (const part of chunk(lrows, 1000)) {
    await db.query(
      `INSERT INTO listings (job_id, source, ext_id, apply_url, source_url, source_closed, first_seen, last_seen)
       SELECT r.job_id, $2, r.ext_id, r.apply_url, r.source_url, r.source_closed, now(), now()
       FROM json_to_recordset($1::json) AS r(job_id int, ext_id text, apply_url text, source_url text, source_closed boolean)
       ON CONFLICT (source, ext_id) DO UPDATE SET job_id = EXCLUDED.job_id, apply_url = EXCLUDED.apply_url,
         source_url = EXCLUDED.source_url, source_closed = EXCLUDED.source_closed, last_seen = now(), gone_at = NULL`,
      [JSON.stringify(part), source],
    );
  }

  // A listing missing from a complete read gets a strike; it's "gone" after 2 consecutive misses
  // (a single miss is often just the list shifting while we page through it). Membership, not clocks.
  let gone = 0;
  if (complete) {
    const seenIds = [...unique.keys()];
    await db.query(`UPDATE listings SET misses = 0 WHERE source = $1 AND ext_id = ANY($2::text[]) AND misses <> 0`, [source, seenIds]);
    const res = await db.query(
      `UPDATE listings SET misses = misses + 1,
         gone_at = CASE WHEN misses + 1 >= 2 THEN COALESCE(gone_at, now()) ELSE gone_at END
       WHERE source = $1 AND gone_at IS NULL AND NOT (ext_id = ANY($2::text[]))
       RETURNING gone_at`,
      [source, seenIds],
    );
    gone = res.rows.filter((r) => r.gone_at).length;
  }
  void runStart;

  return { fetched: lrows.length, newJobs: toInsert.length, gone };
}

/** Recompute job open/closed state and last_seen from listings (after all trackers ran). */
export async function refreshJobState(db: pg.Pool) {
  await db.query(`
    UPDATE jobs j SET last_seen = s.last_seen,
      closed_at = CASE WHEN s.active = 0 THEN COALESCE(j.closed_at, now()) ELSE NULL END
    FROM (SELECT job_id, max(last_seen) AS last_seen,
                 count(*) FILTER (WHERE gone_at IS NULL AND NOT source_closed) AS active
          FROM listings GROUP BY job_id) s
    WHERE s.job_id = j.id`);
  // jobs whose listings were all re-pointed elsewhere
  await db.query(`DELETE FROM jobs j WHERE NOT EXISTS (SELECT 1 FROM listings l WHERE l.job_id = j.id)
                  AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id)`);
}
