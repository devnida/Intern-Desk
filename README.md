# Intern Desk

A personal CRM for finance internship applications. Every day it imports the roles from five public trackers, deduplicates them and lets you manage your applications.

| Tracker | How it is read |
|---|---|
| Trackr · UK off-cycle, Trackr · Germany off-cycle | public JSON API `api.the-trackr.com/programmes` |
| Emergers · IB, Emergers · PE | data embedded in the Next.js page (RSC payload) |
| Trakvia · Europe | data embedded in each list page (`?seite=1..N`, ~170 pages, ~4 min) |

Notes on the data:
- Trakvia shows the employer link only to signed-in users, so the "Find posting" button opens a web search for the original posting title.
- Emergers hides deadlines from non-members, so Emergers roles have no closing date.
- Trackr is the only tracker that says which documents are needed (CV, cover letter, written answers).

## How it works

```
GitHub Actions (daily 06:17 Zurich)          Neon Postgres                  Vercel
npm run sync  ── fetch 5 trackers ──writes──▶ jobs, listings, companies ◀── Next.js CRM (password login)
                                              applications, stage_events
```

- **Dedup**: company (legal suffixes removed) + title + country. One role listed by several trackers becomes one row with several `listings`. For dates, category and apply link, Trackr wins over Emergers, which wins over Trakvia.
- **New**: roles first seen in the latest sync (the first import of each tracker is not "new").
- **Closed**: when a *complete* read of a tracker no longer contains a role, its listing is marked gone; a role is closed when none of its trackers lists it any more (or they mark it closed). A role whose deadline has passed shows "Deadline passed". Applications are never deleted.
- **Unified taxonomy**: categories, types and countries are mapped in `sync/taxonomy.ts`.

## Pages

Today (follow-ups, closing soon, new) · Roles (filters, per-tracker view from the sidebar, sortable columns, bulk stage changes, CSV export) · Role detail (stage, dates, notes, checklist, history) · Applications (statistics + kanban) · Companies (HR email, careers page, notes, all roles) · Sync status · Hidden (companies/categories).

## Development

```bash
npm install
cp .env.example .env.local          # fill in DATABASE_URL, CRM_PASSWORD, SESSION_SECRET
npm run migrate                     # create tables
npm run sync                        # import all trackers (or: npm run sync -- trackr_uk emergers_ib)
TRAKVIA_MAX_PAGES=3 npm run sync -- trakvia   # quick partial test
npm run sync -- --dry               # fetch and print, no DB writes
npm run dev
npm test                            # unit tests; set TEST_PG_URL to also run the DB test (wipes that DB!)
```

## Deploy

1. Neon database (e.g. via the Vercel Neon integration), copy the pooled `DATABASE_URL`.
2. Vercel project from this folder; env vars `DATABASE_URL`, `CRM_PASSWORD`, `SESSION_SECRET`.
3. GitHub repo secret `DATABASE_URL`; the workflow `.github/workflows/sync.yml` runs daily and can be started by hand ("Run workflow").
