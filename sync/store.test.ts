/**
 * Integration test against a throwaway Postgres database: TEST_PG_URL=postgresql://... npm test
 * (skipped when TEST_PG_URL is not set). The database is wiped.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { migrate } from "./db";
import { refreshJobState, storeSource } from "./store";
import type { Listing } from "./sources/types";

const url = process.env.TEST_PG_URL;

const L = (over: Partial<Listing>): Listing => ({
  source: "trackr_de",
  extId: "a",
  title: "M&A Intern",
  company: "Acme Capital",
  locations: [],
  countries: ["Germany"],
  category: "Investment Banking",
  subcategory: null,
  jobType: "Off-cycle",
  startPeriod: "Q1 2027",
  startMonth: "2027-01",
  opensAt: "2026-11-01",
  closesAt: "2026-12-31",
  rolling: null,
  applyUrl: "https://acme.example/jobs/1",
  sourceUrl: "https://tracker.example",
  requirements: null,
  note: null,
  sourceClosed: false,
  ...over,
});

test("store: new, dedup across trackers, closed detection", { skip: !url }, async () => {
  const db = new pg.Pool({ connectionString: url });
  await db.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`);
  await migrate(db);
  const run = async (source: Listing["source"], ls: Listing[], complete = true) => {
    const start = new Date();
    await db.query(`INSERT INTO sync_runs (source, started_at, ok) VALUES ($1, $2, false)`, [source, start]);
    const r = await storeSource(db, source, ls, [], complete, start);
    await db.query(`UPDATE sync_runs SET ok = true WHERE source = $1`, [source]);
    await refreshJobState(db);
    return r;
  };

  // day 1: initial import -> not "new"
  let r = await run("trackr_de", [L({}), L({ extId: "b", title: "PE Intern", category: "Private Equity" })]);
  assert.equal(r.newJobs, 2);
  assert.equal((await db.query(`SELECT count(*)::int n FROM jobs WHERE initial`)).rows[0].n, 2);

  // another tracker lists the same role (different spelling of the company) -> merged
  r = await run("emergers_ib", [
    L({ source: "emergers_ib", extId: "e1", company: "Acme Capital GmbH", locations: ["Frankfurt"], closesAt: null, applyUrl: "https://other" }),
  ]);
  assert.equal(r.newJobs, 0);
  const merged = (await db.query(`SELECT j.*, (SELECT count(*)::int FROM listings l WHERE l.job_id = j.id) n FROM jobs j WHERE title = 'M&A Intern'`)).rows[0];
  assert.equal(merged.n, 2);
  assert.equal(merged.apply_url, "https://acme.example/jobs/1", "Trackr link wins over Emergers");
  assert.deepEqual(merged.locations, ["Frankfurt"]);

  // day 2: a new role appears, "b" disappears from Trackr
  r = await run("trackr_de", [L({}), L({ extId: "c", title: "ECM Intern" })]);
  assert.equal(r.newJobs, 1);
  assert.equal(r.gone, 1);
  const c = (await db.query(`SELECT initial FROM jobs WHERE title = 'ECM Intern'`)).rows[0];
  assert.equal(c.initial, false, "found after the first sync -> shown as new");
  const b = (await db.query(`SELECT closed_at FROM jobs WHERE title = 'PE Intern'`)).rows[0];
  assert.ok(b.closed_at, "role removed from its only tracker is closed");
  const a = (await db.query(`SELECT closed_at FROM jobs WHERE title = 'M&A Intern'`)).rows[0];
  assert.equal(a.closed_at, null);

  // partial read: nothing is marked gone
  r = await run("trackr_de", [L({})], false);
  assert.equal(r.gone, 0);

  // "b" comes back -> reopened, application kept
  await db.query(`INSERT INTO applications (job_id, stage) SELECT id, 'applied' FROM jobs WHERE title = 'PE Intern'`);
  await run("trackr_de", [L({}), L({ extId: "b", title: "PE Intern", category: "Private Equity" }), L({ extId: "c", title: "ECM Intern" })]);
  const b2 = (await db.query(`SELECT j.closed_at, a.stage FROM jobs j JOIN applications a ON a.job_id = j.id WHERE title = 'PE Intern'`)).rows[0];
  assert.equal(b2.closed_at, null);
  assert.equal(b2.stage, "applied");

  // same tracker, two roles with identical title/company/country -> kept apart
  await run("trackr_de", [L({}), L({ extId: "b", title: "PE Intern" }), L({ extId: "c", title: "ECM Intern" }), L({ extId: "d", title: "ECM Intern" })]);
  assert.equal((await db.query(`SELECT count(*)::int n FROM jobs WHERE title = 'ECM Intern'`)).rows[0].n, 2);

  await db.end();
});
