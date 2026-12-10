# Intern Desk

![Intern Desk: the Today page with follow-ups, active applications and interviews (sample data)](docs/screenshot.png)

Intern Desk imports the roles from five public trackers every day and deduplicates them; anyone can browse them and track their own applications. **There are no accounts: each visitor's stages, notes, checklist and hidden items live only in their browser's `localStorage`** (backup/restore as a JSON file from *Your data*). The server stores only the public catalog.

| Tracker | How it is read |
|---|---|
| Trackr 🇬🇧 / 🇩🇪 (summer, spring weeks, off-cycle, graduate, placements; current + next season) | public JSON API `api.the-trackr.com/programmes` |
| Emergers · IB, Emergers · PE | data embedded in the Next.js page (RSC payload) |
| Trakvia · Europe | data embedded in each list page (`?seite=1..N`, ~170 pages, ~4 min) |

Notes on the data:
- Trakvia shows the employer link only to signed-in users, so the "Find posting" button opens a web search for the original posting title.
- Emergers hides deadlines from non-members, so Emergers roles have no closing date.
- Trackr is the only tracker that says which documents are needed (CV, cover letter, written answers).

## How it works

```
GitHub Actions (daily 06:17 Zurich)        Neon Postgres            Vercel (Next.js)
npm run sync ── fetch 5 trackers ──writes──▶ jobs, listings,  ◀─reads─ /api/catalog (cached 1h, one JSON for everyone)
             └─ POST /api/revalidate ─────▶ companies, sync_runs        pages = static shells; the browser filters/sorts
                                                                      the catalog and merges localStorage data
```

- **Catalog**: `/api/catalog` returns every open role plus those closed in the last 120 days, in a compact format (rows + string dictionary, ~2.7 MB raw / ~340 KB brotli for ~11k roles; `encodeCatalog`/`decodeCatalog` in `src/lib/catalog.ts`). It is cached (`use cache`, tag `catalog`), so the database is read about once an hour whatever the traffic. The sync refreshes it right away if `REVALIDATE_URL`/`REVALIDATE_SECRET` are set.
- **In the browser** (`src/lib/job-logic.ts`): status, filters, sorting, stage counts, Today and the statistics, the logic that was SQL in the private version. `src/lib/local-store.ts` holds the visitor's data (validated on load and on import). Each tracked role keeps a small snapshot, so it still shows up after it drops out of the catalog.
- **Role / company pages** are server-rendered from the database (also old roles) with the personal part as a client island.
- **Dedup**: company (legal suffixes removed) + title + country. One role listed by several trackers becomes one row with several `listings`. For dates, category and apply link, Trackr wins over Emergers, which wins over Trakvia.
- **New**: roles first seen since the start of the last *full* sync (`kv.new_since`); partial runs don't move it.
- **Closed**: when two *complete* reads in a row of a tracker no longer contain a role, its listing is marked gone; a role is closed when none of its trackers lists it any more (or they mark it closed). A read much shorter than the previous complete one never closes anything. "Deadline passed" and "Start passed" (start more than 2 months ago) are shown separately.
- **Unified taxonomy**: categories, types and countries are mapped in `sync/taxonomy.ts`.

## Pages

Today (follow-ups, closing soon, new) · Roles (filters, per-tracker view from the sidebar, sortable columns, bulk stage changes, CSV export) · Role detail (stage, dates, notes, checklist, history) · Applications (statistics + kanban) · Companies (HR email, careers page, notes, all roles) · Sync status · Your data (backup/restore/delete, hidden companies and categories).

## Development

```bash
npm install
cp .env.example .env.local          # fill in DATABASE_URL
npm run migrate                     # create tables
npm run sync                        # import all trackers (or: npm run sync -- trackr_uk emergers_ib)
TRAKVIA_MAX_PAGES=3 npm run sync -- trakvia   # quick partial test
npm run sync -- --dry               # fetch and print, no DB writes
npm run dev
npm test                            # unit tests (sync + browser logic); set TEST_PG_URL to also run the DB test (wipes that DB!)
```

## Deploy

1. Neon database (e.g. via the Vercel Neon integration). Use the **pooled** connection string with `sslmode=verify-full`. The build reads it too (the catalog is prerendered), so run the sync once before the first deploy.
2. Vercel project from this folder; env vars `DATABASE_URL` and (optional) `REVALIDATE_SECRET` (≥ 16 random characters).
3. GitHub: secret `DATABASE_URL`; optional secret `REVALIDATE_SECRET` + repository variable `REVALIDATE_URL` (`https://<your-domain>/api/revalidate`). Start the workflow once by hand ("Run workflow"): it creates the tables and does the first import. It then runs daily; the run turns red when any tracker fails.
4. Optional: `TRACKR_SEASON=2027,2028` overrides the Trackr seasons (by default the current and next one, switching in July).
5. GitHub pauses scheduled workflows after 60 days without commits: re-enable it in the Actions tab if that happens.

**Sharing the private app's database** also works (then don't schedule this repo's sync): the public app only reads `jobs`, `listings`, `companies` (never `notes`), `sync_runs` and `kv`. Best with a read-only Postgres role.

Dates are computed in Europe/Zurich. The site is `noindex` (see `src/app/layout.tsx`); remove it to appear in search engines.
