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
    await db.query(`UPDATE sync_runs SET ok = true, complete = $2 WHERE source = $1 AND NOT ok`, [source, complete]);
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

  // day 2: a new role appears, "b" disappears from Trackr: one miss is not enough to close it
  r = await run("trackr_de", [L({}), L({ extId: "c", title: "ECM Intern" })]);
  assert.equal(r.newJobs, 1);
  assert.equal(r.gone, 0);
  assert.equal((await db.query(`SELECT closed_at FROM jobs WHERE title = 'PE Intern'`)).rows[0].closed_at, null);
  // day 3: still missing -> gone
  r = await run("trackr_de", [L({}), L({ extId: "c", title: "ECM Intern" })]);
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

  // Emergers IB and PE (same priority) listing the same role don't overwrite each other back and forth
  await run("emergers_ib", [L({ source: "emergers_ib", extId: "x1", title: "Tie Intern", category: "Investment Banking" })]);
  await run("emergers_pe", [L({ source: "emergers_pe", extId: "x2", title: "Tie Intern", category: "Private Equity" })]);
  await run("emergers_ib", [L({ source: "emergers_ib", extId: "x1", title: "Tie Intern", category: "Investment Banking" })]);
  await run("emergers_pe", [L({ source: "emergers_pe", extId: "x2", title: "Tie Intern", category: "Private Equity" })]);
  assert.equal((await db.query(`SELECT category FROM jobs WHERE title = 'Tie Intern'`)).rows[0].category, "Investment Banking");

  // Trakvia rewrites titles: it merges on the original posting title
  await run("trakvia", [L({ source: "trakvia", extId: "t1", title: "M&A Intern – Q1 2027", titleHint: "M&A Intern", company: "Acme Capital" })]);
  assert.equal((await db.query(`SELECT count(*)::int n FROM listings l JOIN jobs j ON j.id = l.job_id WHERE j.title = 'M&A Intern'`)).rows[0].n, 3);

  await db.end();
});
