"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Download } from "lucide-react";
import { hrefWith, parseFilters } from "@/lib/filters";
import { SOURCE_META, type Stage } from "@/lib/meta";
import { countryOptions, filterJobs, stageCounts, startOptions } from "@/lib/job-logic";
import { useDesk } from "@/lib/use-desk";
import { download, rolesCsv } from "@/lib/csv";
import { zurichToday } from "@/lib/dates";
import { StageCards } from "@/components/stage-cards";
import { FilterBar } from "@/components/filter-bar";
import { JobsTable } from "@/components/jobs-table";
import { Pagination } from "@/components/pagination";
import { Empty, LoadError, Skeleton } from "@/components/ui";

const PAGE_SIZE = 25;

export function RolesView() {
  const params = useSearchParams();
  const sp = useMemo(() => Object.fromEntries(params), [params]);
  const f = useMemo(() => parseFilters(sp), [sp]);
  const { desk, error, retry } = useDesk();

  const data = useMemo(() => {
    if (!desk) return null;
    // tracked roles that dropped out of the catalog still show up under "closed" / "all"
    const extra = f.status === "open" ? [] : desk.tracked.filter((r) => !desk.byId.has(r.id));
    const all = extra.length ? [...desk.rows, ...extra] : desk.rows;
    return {
      matched: filterJobs(all, f, desk.ctx),
      counts: stageCounts(all, f, desk.ctx),
      countries: countryOptions(desk.rows),
      starts: startOptions(desk.rows),
    };
  }, [desk, f]);

  if (!data) return error ? <LoadError error={error} retry={retry} /> : <Skeleton rows={10} />;
  const { matched, counts } = data;
  const total = matched.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = matched.slice((f.page - 1) * PAGE_SIZE, f.page * PAGE_SIZE);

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
        <FilterBar countries={data.countries} starts={data.starts} />
        <StageCards
          counts={counts}
          active={f.stage === "active" || f.stage === "todo" ? "all" : f.stage}
          hrefFor={(s: Stage | "all") => hrefWith("/jobs", sp, { stage: s === "all" ? null : s, page: null })}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-6">
        <p className="text-sm text-muted">
          {total.toLocaleString("en-GB")} {total === 1 ? "role" : "roles"}
          {f.status === "open" ? " open" : f.status === "closed" ? ` closed (last ${desk!.catalog.closed_days} days)` : ""}
          {f.stage !== "all" ? " in this stage" : ""}
        </p>
        <button
          onClick={() => download(`intern-desk-roles-${zurichToday()}.csv`, rolesCsv(matched), "text/csv;charset=utf-8")}
          className="flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm hover:bg-soft"
        >
          <Download className="size-4" /> Export CSV
        </button>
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
