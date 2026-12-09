import { Suspense } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, ExternalLink } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { trackersData } from "@/lib/queries";
import { SOURCES, SOURCE_META } from "@/lib/meta";
import { PageHeader, Skeleton, fmtDateTime } from "@/components/ui";

export const metadata = { title: "Sync status · Intern Desk" };

async function Content() {
  await requireSession();
  const d = await trackersData();
  return (
    <div className="space-y-6 px-5 py-6 md:px-6">
      <p className="text-sm text-muted">
        All trackers are checked once a day (around 06:00 Zurich time). Last sync: <strong className="text-ink">{fmtDateTime(d.syncFinished)}</strong>.
        A role that disappears from its tracker is marked <em>Closed</em>; one whose deadline has passed shows <em>Deadline passed</em>.
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SOURCES.map((s) => {
          const runs = d.runs.filter((r) => r.source === s);
          const last = runs[0];
          const c = d.counts[s];
          return (
            <section key={s} className="rounded-2xl border border-line p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-semibold">
                  <span className="size-2.5 rounded-full" style={{ background: SOURCE_META[s].color }} />
                  {SOURCE_META[s].label}
                </h2>
                <a href={SOURCE_META[s].url} target="_blank" rel="noreferrer" className="text-muted hover:text-ink" aria-label="Open tracker">
                  <ExternalLink className="size-4" />
                </a>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Link href={`/jobs?src=${s}`} className="rounded-lg bg-soft py-2 hover:bg-[#ebecef]">
                  <p className="text-lg font-semibold tabular-nums">{c?.open ?? 0}</p>
                  <p className="text-[11px] text-muted">open</p>
                </Link>
                <div className="rounded-lg bg-soft py-2">
                  <p className="text-lg font-semibold tabular-nums">{c?.closed ?? 0}</p>
                  <p className="text-[11px] text-muted">closed</p>
                </div>
                <div className="rounded-lg bg-soft py-2">
                  <p className="text-lg font-semibold tabular-nums">{c?.total ?? 0}</p>
                  <p className="text-[11px] text-muted">total</p>
                </div>
              </div>
              {last ? (
                <div className="mt-3 text-sm">
                  <p className={`flex items-center gap-1.5 ${last.ok ? "text-[#1d6b34]" : "text-[#b42318]"}`}>
                    {last.ok ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
                    {last.ok ? "Last sync OK" : "Last sync failed"} · {fmtDateTime(last.started_at)}
                  </p>
                  {last.ok && (
                    <p className="mt-1 text-xs text-muted">
                      {last.fetched} roles read · {last.new_jobs} new · {last.gone} removed
                      {!last.complete && " · partial read, closed roles not updated"}
                      {last.info ? ` · ${last.info}` : ""}
                    </p>
                  )}
                  {last.error && <p className="mt-1 rounded-lg bg-rose-bg px-2 py-1 text-xs break-words text-[#9f1d35]">{last.error}</p>}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">Never synced.</p>
              )}
              {runs.length > 1 && (
                <div className="mt-3 flex gap-1" aria-label="Last runs">
                  {runs
                    .slice()
                    .reverse()
                    .map((r) => (
                      <span
                        key={r.id}
                        title={`${fmtDateTime(r.started_at)} · ${r.ok ? `${r.fetched} roles, ${r.new_jobs} new` : r.error}`}
                        className={`h-5 flex-1 rounded-sm ${r.ok ? "bg-green-bd" : "bg-[#f3a9b6]"}`}
                      />
                    ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function TrackersPage() {
  return (
    <>
      <PageHeader title="Sync status" sub="Where the roles come from and whether the daily import worked." />
      <Suspense fallback={<Skeleton rows={6} />}>
        <Content />
      </Suspense>
    </>
  );
}
