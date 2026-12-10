"use client";

import Link from "next/link";
import { ArrowRight, AlarmClock, Sparkles, BellRing } from "lucide-react";
import type { JobRow } from "@/lib/catalog";
import { todayData } from "@/lib/job-logic";
import { useDesk } from "@/lib/use-desk";
import { ClosesCell, CompanyAvatar, Empty, LoadError, Skeleton, SourceChips, StageBadge, Tag, daysFromToday, relDays } from "@/components/ui";

function Stat({ label, value, href, tone }: { label: string; value: number; href: string; tone: string }) {
  return (
    <Link href={href} className={`rounded-xl border px-4 py-3 transition hover:brightness-[0.97] ${tone}`}>
      <p className="text-xs text-ink/70">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </Link>
  );
}

function JobLine({ r, right }: { r: JobRow; right: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0 md:px-6">
      <CompanyAvatar name={r.company} />
      <div className="min-w-0 flex-1">
        <Link href={`/jobs/${r.id}`} className="line-clamp-1 text-sm font-medium hover:underline">
          {r.title}
        </Link>
        <p className="line-clamp-1 text-xs text-muted">
          {r.company} · {r.countries.join(", ") || r.locations.join(", ")} · {r.job_type}
          {r.start_period ? ` · starts ${r.start_period}` : ""}
        </p>
      </div>
      <span className="hidden md:inline">
        <Tag>{r.category}</Tag>
      </span>
      {right}
    </li>
  );
}

function Section({ icon: Icon, title, badge, href, children }: { icon: typeof Sparkles; title: string; badge?: React.ReactNode; href?: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-line">
      <div className="flex items-center justify-between border-b border-line px-5 py-3 md:px-6">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4" /> {title} {badge}
        </h2>
        {href && (
          <Link href={href} className="flex items-center gap-1 text-xs text-muted hover:text-ink">
            See all <ArrowRight className="size-3" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** For first-time visitors: what this is, and that nothing leaves the browser. */
function Intro({ roles }: { roles: number }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-soft px-5 py-4">
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <p className="font-semibold text-balance text-ink">
          {roles.toLocaleString("en-GB")} open finance internships from five public trackers, deduplicated and refreshed every day.
        </p>
        <p className="max-w-2xl text-muted">
          Mark the ones you like, track your applications, set follow-ups and keep notes. There is no account: everything you do is saved
          only in this browser (back it up from <Link href="/settings" className="underline underline-offset-2 hover:text-ink">Your data</Link>).
        </p>
      </div>
      <Link href="/jobs" className="flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-sm font-medium text-white hover:opacity-90">
        Browse roles <ArrowRight className="size-4" />
      </Link>
    </section>
  );
}

export function TodayView() {
  const { desk, error, retry } = useDesk();
  if (!desk) return error ? <LoadError error={error} retry={retry} /> : <Skeleton rows={8} />;
  const d = todayData(desk.rows, desk.tracked, desk.ctx);
  const overdue = d.followUps.filter((r) => (daysFromToday(r.follow_up) ?? 0) < 0);
  return (
    <div className="space-y-6 px-5 py-6 md:px-6">
      {desk.tracked.length === 0 && <Intro roles={desk.rows.filter((r) => r.is_open).length} />}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="New since last sync" value={d.counts.fresh} href="/jobs?fresh=sync" tone="bg-rose-bg border-rose-bd" />
        <Stat label="Closing in 7 days" value={d.counts.closing7} href="/jobs?closes=7&stage=todo&sort=closes&dir=asc" tone="bg-orange-bg border-orange-bd" />
        <Stat label="Active applications" value={d.counts.active} href="/applications" tone="bg-cyan-bg border-cyan-bd" />
        <Stat label="Interviews" value={d.counts.interviews} href="/jobs?stage=interview&status=all" tone="bg-lavender-bg border-lavender-bd" />
      </div>

      <Section
        icon={BellRing}
        title="Follow-ups (next 7 days)"
        badge={overdue.length > 0 && <span className="rounded-full bg-orange-bg px-2 text-xs text-[#9a3b12]">{overdue.length} overdue</span>}
      >
        {d.followUps.length ? (
          <ul>
            {d.followUps.map((r) => (
              <JobLine
                key={r.id}
                r={r}
                right={
                  <div className="flex shrink-0 items-center gap-2">
                    <StageBadge stage={r.stage} />
                    <span className={`w-20 text-right text-xs ${(daysFromToday(r.follow_up) ?? 0) < 0 ? "font-medium text-[#b4541f]" : "text-muted"}`}>
                      {relDays(r.follow_up)}
                    </span>
                  </div>
                }
              />
            ))}
          </ul>
        ) : (
          <Empty>No follow-ups due. Set a reminder date on any role you applied to.</Empty>
        )}
      </Section>

      <Section icon={AlarmClock} title="Closing soon (10 days, not applied yet)" href="/jobs?closes=10&stage=todo&sort=closes&dir=asc">
        {d.closing.length ? (
          <ul>
            {d.closing.map((r) => (
              <JobLine
                key={r.id}
                r={r}
                right={
                  <div className="w-24 shrink-0 text-right text-[13px]">
                    <ClosesCell closes={r.closes_at} rolling={r.rolling} open={r.is_open} />
                  </div>
                }
              />
            ))}
          </ul>
        ) : (
          <Empty>No open deadlines in the next 10 days.</Empty>
        )}
      </Section>

      <Section icon={Sparkles} title="New since the last sync" href="/jobs?fresh=sync">
        {d.fresh.length ? (
          <ul>
            {d.fresh.map((r) => (
              <JobLine
                key={r.id}
                r={r}
                right={
                  <div className="hidden w-28 shrink-0 sm:block">
                    <SourceChips sources={r.live_sources} />
                  </div>
                }
              />
            ))}
          </ul>
        ) : (
          <Empty>Nothing new since the last sync. The trackers are checked once a day.</Empty>
        )}
      </Section>
    </div>
  );
}

