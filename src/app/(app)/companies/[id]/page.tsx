import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Mail, Globe } from "lucide-react";
import { connection } from "next/server";
import { getCompany } from "@/lib/queries";
import { jobStatus } from "@/lib/job-logic";
import { zurichToday } from "@/lib/dates";
import { parseId } from "@/lib/filters";
import { CompanyAvatar, Skeleton, SourceDot, Tag, sourceLabel } from "@/components/ui";
import { ActedOn, CompanyNotes, CompanyRoles, HideToggle } from "./company-client";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (id === null) notFound();
  await connection(); // "open" depends on today's date
  const data = await getCompany(id);
  if (!data) notFound();
  const { company: c, jobs } = data;
  const today = zurichToday();
  const open = jobs.filter((j) => jobStatus(j, today) === "open").length;
  return (
    <>
      <div className="grid gap-0 border-b border-line lg:grid-cols-[1fr_380px]">
        <section className="px-5 py-6 md:px-6">
          <div className="flex items-start gap-3">
            <CompanyAvatar name={c.name} size="lg" />
            <div>
              <h2 className="text-xl font-semibold">{c.name}</h2>
              <p className="text-sm text-muted">
                {open} open {open === 1 ? "role" : "roles"} · {jobs.length} in total
                <ActedOn ids={jobs.map((j) => j.id)} />
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            {c.tier && <Tag>{c.tier}</Tag>}
            {c.sources.map((s) => (
              <span key={s} className="flex items-center gap-1.5 rounded-md border border-line px-2 py-0.5 text-xs">
                <SourceDot source={s} /> {sourceLabel(s)}
              </span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {c.hr_email && (
              <a href={`mailto:${c.hr_email}`} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 hover:bg-soft">
                <Mail className="size-3.5" /> {c.hr_email}
              </a>
            )}
            {c.careers_url && (
              <a href={c.careers_url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 hover:bg-soft">
                Careers page <ExternalLink className="size-3.5" />
              </a>
            )}
            {c.website && (
              <a href={c.website} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 hover:bg-soft">
                <Globe className="size-3.5" /> Website
              </a>
            )}
            <HideToggle id={c.id} name={c.name} />
          </div>
        </section>
        <aside className="px-5 py-6 md:px-6 lg:border-l lg:border-line">
          <CompanyNotes id={c.id} />
        </aside>
      </div>
      <h3 className="px-5 pt-5 pb-3 text-sm font-semibold md:px-6">All roles at {c.name}</h3>
      <CompanyRoles jobs={jobs} newSince={data.newSince} />
    </>
  );
}

export async function generateMetadata({ params }: PageProps<"/companies/[id]">) {
  const id = parseId((await params).id);
  const data = id ? await getCompany(id) : null;
  return { title: data ? `${data.company.name} · Intern Desk` : "Company · Intern Desk" };
}

export default function CompanyPage({ params }: PageProps<"/companies/[id]">) {
  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-5 py-5 md:px-6">
        <Link href="/companies" className="flex size-9 items-center justify-center rounded-lg border border-line hover:bg-soft" aria-label="Back to companies">
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="text-xl font-semibold md:text-2xl">Company</h1>
      </header>
      <Suspense fallback={<Skeleton rows={8} />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}
