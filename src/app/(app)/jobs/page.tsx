import { Suspense } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { PAGE_SIZE, countryOptions, listJobs, stageCounts, startOptions } from "@/lib/queries";
import { hrefWith, parseFilters, type SP } from "@/lib/filters";
import { SOURCE_META, type Stage } from "@/lib/meta";
import { StageCards } from "@/components/stage-cards";
import { FilterBar } from "@/components/filter-bar";
import { JobsTable } from "@/components/jobs-table";
import { Pagination } from "@/components/pagination";
import { Empty, PageHeader, Skeleton } from "@/components/ui";
import { SyncPill } from "@/components/sync-pill";

export const metadata = { title: "Roles · Intern Desk" };

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  await requireSession();
  const sp = await searchParams;
  const f = parseFilters(sp);
  const [{ rows, total }, counts, countries, starts] = await Promise.all([listJobs(f), stageCounts(f), countryOptions(), startOptions()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const exportHref = hrefWith("/export", sp, { page: null });
  return (
    <>
      <div className="space-y-5 border-b border-line px-5 py-5 md:px-6">
        {f.src && (
          <div className="flex items-center gap-2 text-sm">
            <span className="size-2.5 rounded-full" style={{ background: SOURCE_META[f.src].color }} />
            Showing only <strong className="font-semibold">{SOURCE_META[f.src].label}</strong>
            <a href={SOURCE_META[f.src].url} target="_blank" rel="noreferrer" className="text-muted underline decoration-line underline-offset-4 hover:text-ink">
              open tracker
            </a>
          </div>
        )}
        <FilterBar countries={countries} starts={starts} />
        <StageCards counts={counts} active={f.stage === "active" || f.stage === "todo" ? "all" : f.stage} hrefFor={(s: Stage | "all") => hrefWith("/jobs", sp, { stage: s === "all" ? null : s, page: null })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-6">
        <p className="text-sm text-muted">
          {total.toLocaleString("en-GB")} {total === 1 ? "role" : "roles"}
          {f.status === "open" ? " open" : f.status === "closed" ? " closed" : ""}
          {f.stage !== "all" ? " in this stage" : ""}
        </p>
        <a href={exportHref} className="flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm hover:bg-soft">
          <Download className="size-4" /> Export CSV
        </a>
      </div>
      {rows.length ? (
        <JobsTable rows={rows} />
      ) : total > 0 ? (
        <Empty>
          This page is empty.{" "}
          <Link href={hrefWith("/jobs", sp, { page: pages > 1 ? String(pages) : null })} className="underline underline-offset-4">
            Go to page {pages}
          </Link>
        </Empty>
      ) : (
        <Empty>No roles match these filters.</Empty>
      )}
      <Pagination page={f.page} total={pages} hrefFor={(p) => hrefWith("/jobs", sp, { page: p > 1 ? String(p) : null })} />
    </>
  );
}

export default function JobsPage({ searchParams }: PageProps<"/jobs">) {
  return (
    <>
      <PageHeader title="Roles" sub="Every role from all trackers, deduplicated.">
        <Suspense fallback={null}>
          <SyncPill />
        </Suspense>
      </PageHeader>
      <Suspense fallback={<Skeleton rows={10} />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
