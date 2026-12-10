import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeCatalog, encodeCatalog, type Catalog, type CatalogJob } from "./catalog";
import { applicationStats, filterJobs, jobStatus, makeCtx, stageCounts, startBucket, toRow, todayData, trackedRows } from "./job-logic";
import { parseFilters } from "./filters";
import * as store from "./local-store";

// a tiny in-memory localStorage, so the store runs as in a browser (it only touches window when called)
const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: {
    localStorage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    },
    addEventListener() {},
    removeEventListener() {},
  },
});

const TODAY = "2027-03-15";

function job(over: Partial<CatalogJob>): CatalogJob {
  return {
    id: 1,
    title: "M&A Intern",
    company: "Acme Capital",
    company_id: 10,
    locations: ["London"],
    countries: ["United Kingdom"],
    category: "Investment Banking",
    subcategory: null,
    job_type: "Summer",
    start_period: "Summer 2027",
    start_month: "2027-06",
    start_estimated: false,
    opens_at: "2027-01-01",
    closes_at: "2027-04-01",
    rolling: null,
    apply_url: "https://acme.example/jobs/1",
    requirements: { cv: "required", cover_letter: "no" },
    first_seen: "2027-03-10T06:00:00.000Z",
    closed_at: null,
    initial: false,
    primary_source: "trackr_uk",
    sources: ["trackr_uk"],
    live_sources: ["trackr_uk"],
    ...over,
  };
}

const ctx = (local = store.cleanData({}), since = "2027-03-09T05:00:00.000Z") => ({ ...makeCtx(since, local), today: TODAY });

test("status and start buckets", () => {
  assert.equal(jobStatus(job({}), TODAY), "open");
  assert.equal(jobStatus(job({ closed_at: "2027-03-01T00:00:00Z" }), TODAY), "closed");
  assert.equal(jobStatus(job({ closes_at: "2027-03-14" }), TODAY), "deadline");
  assert.equal(jobStatus(job({ closes_at: null, start_period: "Q4 2026", start_month: "2026-12" }), TODAY), "start_passed");
  assert.equal(jobStatus(job({ closes_at: null, start_period: "Q1 2027", start_month: "2027-01" }), TODAY), "open", "started less than 2 months ago");
  assert.equal(jobStatus(job({ closes_at: null, start_period: "2026", start_month: "2026-01" }), TODAY), "start_passed");
  assert.equal(jobStatus(job({ closes_at: null, start_period: "Immediate", start_month: "2020-01" }), TODAY), "open");

  assert.equal(startBucket(job({})), "summer-2027");
  assert.equal(startBucket(job({ start_period: "Q3 2027", start_month: "2027-08" })), "2027-Q3");
  assert.equal(startBucket(job({ start_period: "2028", start_month: "2028-01" })), "year-2028");
  assert.equal(startBucket(job({ start_period: null, start_month: null })), "unknown");
});

test("filters, hidden items and sorting", () => {
  const jobs = [
    job({ id: 1, closes_at: "2027-03-20" }),
    job({ id: 2, company: "Beta Bank", company_id: 20, closes_at: null, live_sources: ["trakvia"], sources: ["trakvia"] }),
    job({ id: 3, company: "Gamma", company_id: 30, category: "Consulting", closes_at: "2027-03-18", first_seen: "2027-01-01T00:00:00.000Z" }),
    job({ id: 4, closed_at: "2027-03-01T00:00:00.000Z" }),
  ];
  let local = store.cleanData({ hidden: { companies: { "20": { label: "Beta Bank" } }, categories: { Consulting: {} } } });
  let c = ctx(local);
  const rows = jobs.map((j) => toRow(j, c));
  const ids = (sp: Record<string, string>) => filterJobs(rows, parseFilters(sp), c).map((r) => r.id);

  assert.deepEqual(ids({}), [1], "hidden company and category are left out; closed role too");
  assert.deepEqual(ids({ hidden: "1", sort: "closes", dir: "asc" }), [3, 1, 2], "nulls last");
  assert.deepEqual(ids({ hidden: "1", src: "trakvia" }), [2]);
  assert.deepEqual(ids({ status: "closed" }), [4]);
  assert.deepEqual(ids({ hidden: "1", fresh: "sync" }), [2, 1], "new since the last sync (newest first)");
  assert.deepEqual(ids({ hidden: "1", closes: "3" }), [3], "closes within 3 days");
  assert.deepEqual(ids({ hidden: "1", closes: "5", sort: "closes", dir: "asc" }), [3, 1], "the 5th day counts");

  // a role you work on stays visible even at a hidden company
  local = store.cleanData({ ...local, apps: { "2": { stage: "applied", events: [] } } });
  c = ctx(local);
  const rows2 = jobs.map((j) => toRow(j, c));
  assert.deepEqual(filterJobs(rows2, parseFilters({}), c).map((r) => r.id).sort(), [1, 2]);
  assert.deepEqual(filterJobs(rows2, parseFilters({ stage: "applied" }), c).map((r) => r.id), [2]);
  assert.equal(stageCounts(rows2, parseFilters({}), c).applied, 1);
});

test("stage changes, applied date, checklist", () => {
  mem.clear();
  const snap = { ...job({}) };
  store.setStages([{ id: 1, snap }], "interested");
  let a = store.cleanData(JSON.parse(mem.get("intern-desk:v1")!)).apps["1"];
  assert.equal(a.stage, "interested");
  assert.equal(a.applied_at, null);
  assert.equal(a.snap?.title, "M&A Intern");

  store.setStages([{ id: 1, snap }], "applied");
  a = store.cleanData(JSON.parse(mem.get("intern-desk:v1")!)).apps["1"];
  assert.ok(a.applied_at, "moving to Applied sets the date");
  const applied = a.applied_at;
  store.setStages([{ id: 1, snap }], "interview");
  a = store.cleanData(JSON.parse(mem.get("intern-desk:v1")!)).apps["1"];
  assert.equal(a.applied_at, applied, "kept on later stages");
  assert.deepEqual(a.events.map((e) => e.stage), ["interested", "applied", "interview"]);

  store.saveDetails(1, snap, { stage: "interview", notes: "hi", contact: "", follow_up: "2027-03-20", applied_on: "2027-02-01" });
  a = store.cleanData(JSON.parse(mem.get("intern-desk:v1")!)).apps["1"];
  assert.equal(a.applied_at, "2027-02-01T12:00:00.000Z", "typed day wins");
  assert.equal(a.events.length, 3, "same stage: no new event");

  store.setStages([{ id: 1, snap }], "discarded");
  a = store.cleanData(JSON.parse(mem.get("intern-desk:v1")!)).apps["1"];
  assert.equal(a.applied_at, null, "cleared when moving back before applying");

  store.setStages([{ id: 9, snap }], "interview");
  store.saveDetails(9, snap, { stage: "interview", notes: "only notes", contact: "", follow_up: "", applied_on: "" });
  a = store.cleanData(JSON.parse(mem.get("intern-desk:v1")!)).apps["9"];
  assert.equal(a.applied_at, null, "editing notes doesn't invent an applied date");

  store.toggleChecklist(2, snap, "cv", true);
  const b = store.cleanData(JSON.parse(mem.get("intern-desk:v1")!)).apps["2"];
  assert.equal(b.stage, "interested", "ticking a document means you're working on it");
  assert.equal(b.checklist.cv, true);
});

test("backup import keeps only valid data", () => {
  mem.clear();
  assert.throws(() => store.parseBackup("not json"));
  assert.throws(() => store.parseBackup('{"hello": 1}'));
  assert.throws(() => store.parseBackup('{"apps": {"1": {"stage": "bogus"}}}'), "a file with nothing readable is refused");
  const parsed = store.parseBackup(
    JSON.stringify({
      apps: { "5": { stage: "offer", notes: "x".repeat(20000), events: [{ stage: "offer", at: "2027-01-01T00:00:00Z" }, { stage: "bogus", at: "x" }] }, abc: { stage: "applied" }, "6": { stage: "nope" } },
      hidden: { categories: { "Not a category": {}, Consulting: {} }, companies: { "7": { label: "<b>Seven</b>" } } },
      companyNotes: { "7": "note", x: "bad" },
    }),
  );
  assert.equal(Object.keys(parsed.apps).length, 1);
  assert.equal(store.restoreBackup(parsed), true);
  const d = store.cleanData(JSON.parse(mem.get("intern-desk:v1")!));
  assert.equal(d.apps["5"].notes.length, 10000);
  assert.equal(d.apps["5"].events.length, 1);
  assert.deepEqual(Object.keys(d.hidden.categories), ["Consulting"]);
  assert.deepEqual(Object.keys(d.companyNotes), ["7"]);
});

test("today and statistics", () => {
  const jobs = [job({ id: 1, closes_at: "2027-03-18" }), job({ id: 2, closes_at: "2027-03-30" })];
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const local = store.cleanData({
    apps: {
      "2": {
        stage: "interview",
        applied_at: "2027-03-01T12:00:00Z",
        follow_up: "2027-03-14",
        events: [
          { stage: "applied", at: "2027-03-01T12:00:00Z" },
          { stage: "interview", at: "2027-03-11T12:00:00Z" },
        ],
      },
      // gone from the catalog: rebuilt from its saved copy
      "99": { stage: "rejected", applied_at: "2027-02-01T12:00:00Z", events: [{ stage: "rejected", at: "2027-02-05T12:00:00Z" }], snap: { title: "Old role", company: "Delta", category: "Private Equity" } },
    },
  });
  const c = ctx(local);
  const rows = jobs.map((j) => toRow(j, c));
  const tracked = trackedRows(byId, c);
  assert.equal(tracked.length, 2);
  const t = todayData(rows, tracked, c);
  assert.deepEqual(t.closing.map((r) => r.id), [1], "applied roles aren't 'closing soon'");
  assert.deepEqual(t.followUps.map((r) => r.id), [2]);
  assert.equal(t.counts.interviews, 1);

  const s = applicationStats(tracked, local, TODAY);
  assert.equal(s.totals.sent, 2);
  assert.equal(s.totals.responded, 2);
  assert.equal(s.totals.interviews, 1);
  assert.equal(s.totals.avg_days, 7, "10 days and 4 days");
  assert.equal(s.weeks.length, 8);
  assert.equal(s.weeks.at(-1)!.week, "2027-03-15");
  assert.equal(s.weeks.find((w) => w.week === "2027-03-01")!.n, 1);
});

test("catalog wire format round-trips", () => {
  const cat: Catalog = {
    generated_at: "2027-03-15T06:00:00.000Z",
    new_since: "2027-03-14T05:00:00.000Z",
    closed_days: 120,
    sync: { finished: null, started: null, stale: true, failing: [] },
    jobs: [
      job({}),
      job({ id: 2, apply_url: "https://www.google.com/search?q=Acme%20%22M%26A%20Intern%22", requirements: null, rolling: false, closed_at: "2027-03-02T10:00:00.000Z" }),
      job({ id: 3, locations: [], countries: [], start_estimated: true, initial: true, subcategory: "M&A" }),
    ],
    companies: [{ id: 10, name: "Acme Capital", tier: null, hr_email: "hr@acme.example", careers_url: null, website: null, sources: ["trackr_uk"], total_roles: 3 }],
  };
  const back = decodeCatalog(JSON.parse(JSON.stringify(encodeCatalog(cat))));
  assert.deepEqual(back, cat);
});
