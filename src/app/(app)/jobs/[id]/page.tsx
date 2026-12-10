import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Mail, Building2, Info } from "lucide-react";
import { connection } from "next/server";
import { getJob } from "@/lib/queries";
import { parseId } from "@/lib/filters";
import { SOURCE_META, isSource } from "@/lib/meta";
import { jobStatus } from "@/lib/job-logic";
import { snapOf } from "@/lib/catalog";
import { zurichToday } from "@/lib/dates";
import {
  ClosesCell,
  CompanyAvatar,
  NewBadge,
  Skeleton,
  SourceDot,
  StatusPill,
  STATUS_LABEL,
  Tag,
  fmtDate,
  fmtDateTime,
  sourceLabel,
} from "@/components/ui";
import { MissingRole, PersonalPanel, RoleHistory, RoleStage } from "./role-client";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line px-3.5 py-2.5">
      <dt className="text-[11px] font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (id === null) notFound();
  await connection(); // status depends on today's date
  const data = await getJob(id);
  if (!data) return <MissingRole id={id} />;
  const { listings, company } = data;
  const status = jobStatus(data.job, zurichToday());
  const job = { ...data.job, status, is_open: status === "open", is_new: !data.job.initial && data.job.first_seen >= data.newSince };
  const isTrakviaOnly = listings.every((l) => l.source === "trakvia");

  return (
    <div className="grid gap-0 lg:grid-cols-[1fr_380px]">
      <section className="min-w-0 border-line px-5 py-6 md:px-6 lg:border-r">
        <div className="flex items-start gap-3">
          <CompanyAvatar name={job.company} size="lg" />
          <div className="min-w-0">
            <h2 className="text-lg leading-snug font-semibold md:text-xl">{job.title}</h2>
            <p className="text-sm text-muted">
              {job.company_id ? (
                <Link href={`/companies/${job.company_id}`} className="underline decoration-line underline-offset-4 hover:text-ink">
                  {job.company}
                </Link>
              ) : (
                job.company
              )}
              {job.locations.length > 0 && ` · ${job.locations.join(" · ")}`}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <RoleStage id={job.id} />
          {job.is_new && <NewBadge />}
          <StatusPill status={job.status} />
          <Tag>{job.category}</Tag>
          {job.subcategory && job.subcategory !== job.category && <Tag>{job.subcategory}</Tag>}
          <Tag>{job.job_type}</Tag>
          {job.countries.map((c) => (
            <Tag key={c}>{c}</Tag>
          ))}
          {job.apply_url && (
            <a
              href={job.apply_url}
              target="_blank"
              rel="noreferrer"
              className="ml-auto flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-black"
            >
              {isTrakviaOnly ? "Find posting" : "Open posting"} <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
        {isTrakviaOnly && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
            <Info className="mt-px size-3.5 shrink-0" /> Trakvia only shows the employer link to signed-in users, so this opens a web search for the
            original posting title.
          </p>
        )}

        <dl className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          <Fact label="Opens">{fmtDate(job.opens_at)}</Fact>
          <Fact label="Closes">
            <ClosesCell closes={job.closes_at} rolling={job.rolling} open={job.is_open} />
          </Fact>
          <Fact label="Start">
            {job.start_period ?? "—"}
            {job.start_estimated && <span className="block text-[11px] text-muted">estimated from the title / programme type</span>}
          </Fact>
          <Fact label="Status">{job.status === "closed" && job.closed_at ? `Closed (gone from trackers ${fmtDate(job.closed_at)})` : STATUS_LABEL[job.status]}</Fact>
          <Fact label="Found">{fmtDateTime(job.first_seen)}</Fact>
          <Fact label="Last seen">{fmtDateTime(job.last_seen)}</Fact>
          {company?.tier && <Fact label="Tier">{company.tier}</Fact>}
          {job.rolling && <Fact label="Rolling">Yes, apply early</Fact>}
        </dl>

        {job.note && (
          <div className="mt-5 rounded-xl border border-line bg-soft p-4 text-sm">
            <p className="mb-1 text-xs font-medium tracking-wide text-muted uppercase">Tracker note</p>
            <p>{job.note}</p>
          </div>
        )}

        <h3 className="mt-7 mb-2 text-sm font-semibold">Trackers listing this role ({listings.length})</h3>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line text-sm">
          {listings.map((l) => (
            <li key={l.source + l.ext_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
              <span className="flex min-w-[150px] items-center gap-2 font-medium">
                <SourceDot source={l.source} /> {isSource(l.source) ? SOURCE_META[l.source].label : l.source}
              </span>
              <span className="text-xs text-muted">
                first seen {fmtDate(l.first_seen)} · {l.gone_at ? `removed ${fmtDate(l.gone_at)}` : l.source_closed ? "marked closed" : `last seen ${fmtDate(l.last_seen)}`}
              </span>
              <span className="ml-auto flex gap-3 text-xs">
                {l.apply_url && l.source !== "trakvia" && (
                  <a href={l.apply_url} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-4 hover:decoration-ink">
                    posting
                  </a>
                )}
                {l.source_url && (
                  <a href={l.source_url} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-4 hover:decoration-ink">
                    {sourceLabel(l.source)}
                  </a>
                )}
              </span>
            </li>
          ))}
        </ul>

        {company && (company.hr_email || company.careers_url || company.website) && (
          <>
            <h3 className="mt-7 mb-2 flex items-center gap-2 text-sm font-semibold">
              <Building2 className="size-4" /> {company.name}
            </h3>
            <div className="flex flex-wrap gap-2 text-sm">
              {company.hr_email && (
                <a href={`mailto:${company.hr_email}`} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 hover:bg-soft">
                  <Mail className="size-3.5" /> {company.hr_email}
                </a>
              )}
              {company.careers_url && (
                <a href={company.careers_url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 hover:bg-soft">
                  Careers page <ExternalLink className="size-3.5" />
                </a>
              )}
              <Link href={`/companies/${company.id}`} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 hover:bg-soft">
                All roles at {company.name}
              </Link>
            </div>
          </>
        )}

        <RoleHistory id={job.id} />
      </section>

      <aside className="space-y-7 px-5 py-6 md:px-6">
        <PersonalPanel id={job.id} snap={snapOf(job)} requirements={job.requirements} />
      </aside>
    </div>
  );
}

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">) {
  const id = parseId((await params).id);
  const data = id ? await getJob(id) : null;
  return { title: data ? `${data.job.title} · ${data.job.company} · Intern Desk` : "Role · Intern Desk" };
}

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-5 py-5 md:px-6">
        <Link href="/jobs" className="flex size-9 items-center justify-center rounded-lg border border-line hover:bg-soft" aria-label="Back to roles">
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="text-xl font-semibold md:text-2xl">Role</h1>
      </header>
      <Suspense fallback={<Skeleton rows={8} />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}
