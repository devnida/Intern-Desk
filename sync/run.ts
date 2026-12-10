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
  // one sync at a time (a local run overlapping the GitHub Action would race on inserts)
  const lock = await db.connect();
  // Neon may drop this idle connection during long tracker downloads: that ends the lock, not the sync
  let lockLost = false;
  lock.on("error", (e) => {
    lockLost = true;
    console.log(`::warning::sync lock connection dropped: ${e.message}`);
  });
  const got = await lock.query<{ ok: boolean }>(`SELECT pg_try_advisory_lock(424242) AS ok`);
  if (!got.rows[0].ok) {
    console.error("another sync is running, exiting");
    lock.release();
    await db.end();
    process.exit(1);
  }
  const full = picked.length === 0;
  // DB clock, not this machine's: "new" roles are compared with first_seen written by the DB
  const syncStart = (await db.query<{ now: string }>(`SELECT now()::text AS now`)).rows[0].now;
  await db.query(`INSERT INTO kv (key, value) VALUES ('sync_started', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [
    syncStart,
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
      // a read much shorter than the last complete one is not trusted to close roles
      const prev = await db.query<{ fetched: number }>(
        `SELECT fetched FROM sync_runs WHERE source = $1 AND ok AND complete ORDER BY id DESC LIMIT 1`,
        [s.id],
      );
      if (r.complete && prev.rows[0] && r.listings.length < prev.rows[0].fetched * 0.7) {
        r.complete = false;
        r.info = `${r.info ? `${r.info}, ` : ""}only ${r.listings.length} vs ${prev.rows[0].fetched} last time: closed detection skipped`;
      }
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
  await db.query(`INSERT INTO kv (key, value) VALUES ('sync_finished', now()::text) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
  // roles first seen since the start of the last *full* sync are "new" (partial/manual runs don't reset it)
  if (full && failures < sources.length) {
    await db.query(`INSERT INTO kv (key, value) VALUES ('new_since', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [syncStart]);
  }
  if (lockLost) lock.release(true);
  else {
    await lock.query(`SELECT pg_advisory_unlock(424242)`).catch(() => {});
    lock.release();
  }
  await db.end();
  await revalidateSite();
  // red GitHub Action (and an email) as soon as one tracker fails; the others are stored anyway
  if (failures > 0) {
    console.log(`::error::${failures} of ${sources.length} trackers failed (see Sync status in the app)`);
    process.exit(1);
  }
}

/** Tell the website to drop its cached catalog (optional: otherwise it refreshes within the hour). */
async function revalidateSite() {
  const url = process.env.REVALIDATE_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!url || !secret) return;
  try {
    const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(20_000) });
    console.log(res.ok ? "✓ website cache refreshed" : `::warning::website refresh failed: HTTP ${res.status}`);
  } catch (e) {
    console.log(`::warning::website refresh failed: ${e instanceof Error ? e.message : e}`);
  }
}

await main();
