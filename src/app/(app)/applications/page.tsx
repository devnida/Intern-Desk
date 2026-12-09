import { Suspense } from "react";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { applicationStats, pipelineJobs } from "@/lib/queries";
import { CHECKLIST, STAGE_META, type Stage } from "@/lib/meta";
import { CompanyAvatar, PageHeader, Skeleton, TONE, daysFromToday, fmtDay, relDays } from "@/components/ui";
import { MoveButtons } from "./move-buttons";

export const metadata = { title: "Applications · Intern Desk" };

const COLUMNS: Stage[] = ["interested", "applied", "interview", "offer", "rejected"];

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

function Kpi({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border border-line px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted">{sub}</p>}
    </div>
  );
}

async function Stats() {
  await requireSession();
  const { totals: t, weeks, byCat } = await applicationStats();
  const max = Math.max(1, ...weeks.map((w) => w.n));
  const maxCat = Math.max(1, ...byCat.map((c) => c.sent));
  return (
    <div className="space-y-4 border-b border-line px-5 py-5 md:px-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Applications sent" value={t.sent} sub={`${t.waiting} waiting for an answer`} />
        <Kpi label="Response rate" value={pct(t.responded, t.sent)} sub={`${t.responded} answered`} />
        <Kpi label="Interview rate" value={pct(t.interviews, t.sent)} sub={`${t.interviews} interviews`} />
        <Kpi label="Offers" value={t.offers} sub={t.interviews ? `${pct(t.offers, t.interviews)} of interviews` : undefined} />
        <Kpi label="Rejections" value={t.rejected} />
        <Kpi label="Avg. time to answer" value={t.avg_days !== null ? `${Math.round(t.avg_days)} d` : "—"} sub="from applying to first reply" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line p-4">
          <p className="mb-3 text-xs font-medium text-muted">Applications per week (last 8 weeks)</p>
          <div className="flex h-28 items-end gap-2" role="img" aria-label="Applications per week">
            {weeks.map((w) => (
              <div key={w.week} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] tabular-nums text-muted">{w.n || ""}</span>
                <div className="w-full rounded-t-md bg-accent/80" style={{ height: `${(w.n / max) * 76}px`, minHeight: w.n ? 4 : 1 }} />
                <span className="text-[10px] text-muted">{fmtDay(w.week)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-line p-4">
          <p className="mb-3 text-xs font-medium text-muted">By category: sent · interviews</p>
          {byCat.length ? (
            <ul className="space-y-1.5">
              {byCat.map((c) => (
                <li key={c.category} className="grid grid-cols-[150px_1fr_70px] items-center gap-3 text-xs">
                  <span className="truncate" title={c.category}>
                    {c.category}
                  </span>
                  <span className="relative h-3 rounded-full bg-soft">
                    <span className="absolute inset-y-0 left-0 rounded-full bg-cyan-bd" style={{ width: `${(c.sent / maxCat) * 100}%` }} />
                    <span className="absolute inset-y-0 left-0 rounded-full bg-[#7b5cf0]" style={{ width: `${(c.interviews / maxCat) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums text-muted">
                    {c.sent} · {c.interviews}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-xs text-muted">Statistics appear once you mark roles as Applied.</p>
          )}
        </div>
      </div>
    </div>
  );
}

async function Board() {
  await requireSession();
  const rows = await pipelineJobs();
  return (
    <div className="flex gap-4 overflow-x-auto px-5 py-6 md:px-6">
      {COLUMNS.map((col) => {
        const items = rows.filter((r) => r.stage === col);
        return (
          <section key={col} className="flex w-72 shrink-0 flex-col rounded-2xl bg-soft">
            <header className={`flex items-center justify-between rounded-t-2xl border-b px-4 py-3 ${TONE[STAGE_META[col].tone]}`}>
              <h2 className="text-sm font-semibold">{STAGE_META[col].label}</h2>
              <span className="text-sm tabular-nums text-ink/70">{items.length}</span>
            </header>
            <ul className="flex flex-col gap-2 p-2">
              {items.length === 0 && <li className="px-2 py-6 text-center text-xs text-muted">Empty</li>}
              {items.map((r) => {
                const done = CHECKLIST.filter((c) => r.checklist?.[c.key]).length;
                const closeIn = daysFromToday(r.closes_at);
                return (
                  <li key={r.id} className="rounded-xl border border-line bg-panel p-3 shadow-[0_1px_0_rgba(0,0,0,0.03)]">
                    <div className="flex items-start gap-2">
                      <CompanyAvatar name={r.company} />
                      <div className="min-w-0 flex-1">
                        <Link href={`/jobs/${r.id}`} className="line-clamp-2 text-sm leading-snug font-medium hover:underline">
                          {r.title}
                        </Link>
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted">
                          {r.company} · {r.category}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      {r.applied_at && <span>Sent {fmtDay(r.applied_at)}</span>}
                      {col === "interested" && r.closes_at && closeIn !== null && closeIn >= 0 && (
                        <span className={closeIn <= 7 ? "font-medium text-[#b4541f]" : ""}>Closes {relDays(r.closes_at)}</span>
                      )}
                      {r.follow_up && (
                        <span className={(daysFromToday(r.follow_up) ?? 0) < 0 ? "font-medium text-[#b4541f]" : ""}>⏰ {relDays(r.follow_up)}</span>
                      )}
                      {done > 0 && (
                        <span title="Checklist">
                          ☑ {done}/{CHECKLIST.length}
                        </span>
                      )}
                      {r.has_notes && <span>📝 notes</span>}
                    </div>
                    <MoveButtons id={r.id} stage={col} />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export default function ApplicationsPage() {
  return (
    <>
      <PageHeader title="Applications" sub="Your pipeline and how it's going." />
      <Suspense fallback={<Skeleton rows={3} />}>
        <Stats />
      </Suspense>
      <Suspense fallback={<Skeleton rows={6} />}>
        <Board />
      </Suspense>
    </>
  );
}
