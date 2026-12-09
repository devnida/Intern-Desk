import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, AlarmClock, Sparkles, BellRing } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { todayData, type JobRow } from "@/lib/queries";
import { SyncPill } from "@/components/sync-pill";
import { ClosesCell, CompanyAvatar, Empty, PageHeader, Skeleton, SourceChips, StageBadge, Tag, daysFromToday, relDays } from "@/components/ui";

export const metadata = { title: "Today · Intern Desk" };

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

async function Content() {
  await requireSession();
  const d = await todayData();
  const overdue = d.followUps.filter((r) => (daysFromToday(r.follow_up) ?? 0) < 0);
  return (
    <div className="space-y-6 px-5 py-6 md:px-6">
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
                    <SourceChips sources={r.sources} />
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

export default function TodayPage() {
  return (
    <>
      <PageHeader title="Today">
        <Suspense fallback={null}>
          <SyncPill />
        </Suspense>
      </PageHeader>
      <Suspense fallback={<Skeleton rows={8} />}>
        <Content />
      </Suspense>
    </>
  );
}
