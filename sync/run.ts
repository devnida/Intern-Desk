/**
 * Daily sync: fetch every tracker, store roles, detect closed ones.
 *   npm run sync                      all trackers
 *   npm run sync -- trackr_uk trakvia only some
 *   npm run sync -- --dry             fetch and print, no DB writes
 * TRAKVIA_MAX_PAGES=3 limits Trakvia while testing (closed detection is then skipped).
 */
import { SOURCES, isSource, type SourceId } from "../src/lib/meta";
import { connect, migrate } from "./db";
import { refreshJobState, storeSource } from "./store";
import { fillStart } from "./taxonomy";
import { emergersIb, emergersPe } from "./sources/emergers";
import { trackrDe, trackrUk } from "./sources/trackr";
import { trakvia } from "./sources/trakvia";
import type { Source } from "./sources/types";

const ALL: Record<SourceId, Source> = {
  trackr_uk: trackrUk,
  trackr_de: trackrDe,
  emergers_ib: emergersIb,
  emergers_pe: emergersPe,
  trakvia,
};

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const picked = args.filter(isSource);
const sources = (picked.length ? picked : [...SOURCES]).map((id) => ALL[id]);

async function main() {
  if (dry) {
    for (const s of sources) {
      const r = await s.fetch();
      r.listings.forEach(fillStart);
      console.log(`${s.id}: ${r.listings.length} roles, complete=${r.complete} ${r.info ?? ""}`);
      console.log(JSON.stringify(r.listings.slice(0, 2), null, 2));
    }
    return;
  }

  const db = connect();
  await migrate(db);
  const syncStart = new Date();
  await db.query(`INSERT INTO kv (key, value) VALUES ('sync_started', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [
    syncStart.toISOString(),
  ]);
  let failures = 0;
  for (const s of sources) {
    const started = new Date();
    const run = await db.query<{ id: number }>(`INSERT INTO sync_runs (source, started_at) VALUES ($1, $2) RETURNING id`, [s.id, started]);
    const runId = run.rows[0].id;
    try {
      const r = await s.fetch();
      r.listings.forEach(fillStart);
      if (r.listings.length === 0) throw new Error("0 roles returned: refusing to treat everything as closed");
      const res = await storeSource(db, s.id, r.listings, r.companies, r.complete, started);
      await db.query(
        `UPDATE sync_runs SET finished_at = now(), ok = true, complete = $2, fetched = $3, new_jobs = $4, gone = $5, info = $6 WHERE id = $1`,
        [runId, r.complete, res.fetched, res.newJobs, res.gone, r.info ?? null],
      );
      console.log(`✓ ${s.id}: ${res.fetched} roles, ${res.newJobs} new, ${res.gone} gone${r.complete ? "" : " (partial: closed detection skipped)"}`);
    } catch (e) {
      failures++;
      const msg = (e as Error).message ?? String(e);
      await db.query(`UPDATE sync_runs SET finished_at = now(), ok = false, error = $2 WHERE id = $1`, [runId, msg.slice(0, 2000)]);
      console.error(`✗ ${s.id}: ${msg}`);
    }
  }
  await refreshJobState(db);
  await db.query(`INSERT INTO kv (key, value) VALUES ('sync_finished', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [
    new Date().toISOString(),
  ]);
  await db.end();
  // fail the GitHub Action only if every tracker failed
  if (failures === sources.length) process.exit(1);
}

await main();
