"use client";

import Link from "next/link";
import { useHydrated, useLocalData, type JobSnap } from "@/lib/local-store";
import type { Requirements } from "@/lib/meta";
import { CompanyAvatar, Skeleton, StageBadge, StatusPill, Tag, fmtDateTime } from "@/components/ui";
import { DetailForm } from "./detail-form";
import { Checklist } from "./checklist";

/** The visitor's stage for this role (from this browser). */
export function RoleStage({ id }: { id: number }) {
  const app = useLocalData().apps[String(id)];
  return <StageBadge stage={app?.stage ?? "new"} />;
}

export function RoleHistory({ id }: { id: number }) {
  const events = useLocalData().apps[String(id)]?.events ?? [];
  if (!events.length) return null;
  return (
    <>
      <h3 className="mt-7 mb-2 text-sm font-semibold">Your history</h3>
      <ol className="space-y-1.5 text-sm">
        {events.map((e, i) => (
          <li key={i} className="flex items-center gap-3">
            <span className="w-32 shrink-0 text-xs text-muted">{fmtDateTime(e.at)}</span>
            <StageBadge stage={e.stage} />
          </li>
        ))}
      </ol>
    </>
  );
}

export function PersonalPanel({ id, snap, requirements }: { id: number; snap: JobSnap | null; requirements: Requirements | null }) {
  // the form needs this browser's data: never render it with the empty server snapshot
  if (!useHydrated()) return <Skeleton rows={6} />;
  return (
    <>
      <DetailForm id={id} snap={snap} />
      <Checklist id={id} snap={snap} requirements={requirements} />
    </>
  );
}

/** The role is gone from the database; show what this browser remembers about it. */
export function MissingRole({ id }: { id: number }) {
  const hydrated = useHydrated();
  const app = useLocalData().apps[String(id)];
  if (!hydrated) return <Skeleton rows={6} />;
  if (!app?.snap)
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 px-6 text-center">
        <h2 className="text-lg font-semibold">Not found</h2>
        <p className="text-sm text-muted">This role doesn&apos;t exist (any more).</p>
        <Link href="/jobs" className="rounded-lg border border-line px-4 py-2 text-sm hover:bg-soft">
          Back to roles
        </Link>
      </div>
    );
  const s = app.snap;
  return (
    <div className="grid gap-0 lg:grid-cols-[1fr_380px]">
      <section className="min-w-0 border-line px-5 py-6 md:px-6 lg:border-r">
        <div className="flex items-start gap-3">
          <CompanyAvatar name={s.company} size="lg" />
          <div className="min-w-0">
            <h2 className="text-lg leading-snug font-semibold md:text-xl">{s.title}</h2>
            <p className="text-sm text-muted">
              {s.company}
              {s.locations.length > 0 && ` · ${s.locations.join(" · ")}`}
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <StageBadge stage={app.stage} />
          <StatusPill status="closed" />
          <Tag>{s.category}</Tag>
          <Tag>{s.job_type}</Tag>
        </div>
        <p className="mt-5 rounded-xl border border-line bg-soft p-4 text-sm text-muted">
          The trackers no longer list this role, so only the copy saved in your browser is left.
        </p>
        <RoleHistory id={id} />
      </section>
      <aside className="space-y-7 px-5 py-6 md:px-6">
        <PersonalPanel id={id} snap={s} requirements={null} />
      </aside>
    </div>
  );
}
