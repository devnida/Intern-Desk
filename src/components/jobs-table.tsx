"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { MoreVertical, ExternalLink, FileText, Archive, Heart, Send, ChevronDown, EyeOff, Building2, ArrowUp, ArrowDown } from "lucide-react";
import { bulkSetStage, hideCategory, hideCompany, setStage } from "@/app/actions";
import { STAGES, STAGE_META, type Stage } from "@/lib/meta";
import { defaultDir, type SortKey } from "@/lib/filters";
import type { JobRow } from "@/lib/queries";
import { ClosesCell, CompanyAvatar, NewBadge, SourceDots, StatusPill, Tag, TONE, fmtShort } from "./ui";

export function StageSelect({ id, stage }: { id: number; stage: Stage }) {
  const [value, setValue] = useState(stage);
  const [prevStage, setPrevStage] = useState(stage);
  const [pending, start] = useTransition();
  if (prevStage !== stage) {
    // the server changed the stage (e.g. bulk action): follow it
    setPrevStage(stage);
    setValue(stage);
  }
  return (
    <span className={`relative inline-flex items-center ${pending ? "opacity-50" : ""}`}>
      <select
        aria-label="Stage"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.value as Stage;
          setValue(v);
          start(() => setStage(id, v));
        }}
        className={`h-7 cursor-pointer appearance-none rounded-full border pr-6 pl-3 text-xs leading-none outline-none [field-sizing:content] focus-visible:ring-2 focus-visible:ring-ink/30 ${TONE[STAGE_META[value].tone]}`}
      >
        {STAGES.map((s) => (
          <option key={s} value={s}>
            {STAGE_META[s].short}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2 size-3 text-ink/50" strokeWidth={2} />
    </span>
  );
}

function RowMenu({ row }: { row: JobRow }) {
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const run = (fn: () => Promise<void>) => {
    setOpen(false);
    start(fn);
  };
  const item = "flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-soft";
  return (
    <div ref={ref} className="relative">
      <button
        aria-label="Actions"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex size-8 items-center justify-center rounded-md text-muted hover:bg-soft hover:text-ink"
      >
        <MoreVertical className="size-4" />
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-xl border border-line bg-panel py-1 text-sm shadow-lg">
          {row.apply_url && (
            <a href={row.apply_url} target="_blank" rel="noreferrer" className={item}>
              <ExternalLink className="size-4 text-muted" /> Open posting
            </a>
          )}
          <Link href={`/jobs/${row.id}`} className={item}>
            <FileText className="size-4 text-muted" /> Details &amp; notes
          </Link>
          {row.company_id && (
            <Link href={`/companies/${row.company_id}`} className={item}>
              <Building2 className="size-4 text-muted" /> Company page
            </Link>
          )}
          <div className="my-1 border-t border-line" />
          <button onClick={() => run(() => setStage(row.id, "interested"))} className={item}>
            <Heart className="size-4 text-muted" /> Interested
          </button>
          <button onClick={() => run(() => setStage(row.id, "applied"))} className={item}>
            <Send className="size-4 text-muted" /> Applied
          </button>
          <button onClick={() => run(() => setStage(row.id, "discarded"))} className={item}>
            <Archive className="size-4 text-muted" /> Discard
          </button>
          <div className="my-1 border-t border-line" />
          {row.company_id && (
            <button onClick={() => run(() => hideCompany(row.company_id!))} className={item}>
              <EyeOff className="size-4 text-muted" /> Hide {row.company.length > 18 ? "company" : row.company}
            </button>
          )}
          <button onClick={() => run(() => hideCategory(row.category))} className={item}>
            <EyeOff className="size-4 text-muted" /> Hide “{row.category}”
          </button>
        </div>
      )}
    </div>
  );
}

function useSortHref(k: SortKey) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const sort = (sp.get("sort") as SortKey) || "new";
  const dir = sp.get("dir") || defaultDir(sort);
  const on = sort === k;
  const p = new URLSearchParams(sp.toString());
  p.set("sort", k);
  p.set("dir", on ? (dir === "asc" ? "desc" : "asc") : defaultDir(k));
  p.delete("page");
  return { href: `${pathname}?${p}`, on, dir };
}

function SortLink({ label, k }: { label: string; k: SortKey }) {
  const { href, on, dir } = useSortHref(k);
  return (
    <Link href={href} scroll={false} className={`inline-flex items-center gap-1 hover:text-ink ${on ? "text-ink" : "text-ink/60"}`}>
      {label}
      {on ? dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : null}
    </Link>
  );
}

function SortTh({ label, k, className = "" }: { label: string; k?: SortKey; className?: string }) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const base = "border-r border-line px-3 py-3 font-medium whitespace-nowrap last:border-r-0";
  if (!k) return <th className={`${base} ${className}`}>{label}</th>;
  const sort = (sp.get("sort") as SortKey) || "new";
  const dir = sp.get("dir") || defaultDir(sort);
  const on = sort === k;
  const nextDir = on ? (dir === "asc" ? "desc" : "asc") : defaultDir(k);
  const p = new URLSearchParams(sp.toString());
  p.set("sort", k);
  p.set("dir", nextDir);
  p.delete("page");
  return (
    <th className={`${base} ${className}`} aria-sort={on ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={`${pathname}?${p}`} scroll={false} className={`inline-flex items-center gap-1 hover:text-ink ${on ? "text-ink" : "text-ink/70"}`}>
        {label}
        {on ? dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : null}
      </Link>
    </th>
  );
}

export function JobsTable({ rows, sortable = true }: { rows: JobRow[]; sortable?: boolean }) {
  const [picked, setSelected] = useState<Set<number>>(new Set());
  const [pending, start] = useTransition();
  const ids = rows.map((r) => r.id);
  // only rows still on screen count as selected (after filtering / paging)
  const selected = new Set(ids.filter((i) => picked.has(i)));
  const all = ids.length > 0 && ids.every((i) => selected.has(i));

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const bulk = (stage: Stage) =>
    start(async () => {
      await bulkSetStage([...selected], stage);
      setSelected(new Set());
    });

  return (
    <div>
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-soft px-5 py-2.5 text-sm md:px-6">
          <span className="font-medium">{selected.size} selected</span>
          <span className="text-muted">→ move to</span>
          {(["interested", "applied", "discarded", "new"] as Stage[]).map((s) => (
            <button
              key={s}
              disabled={pending}
              onClick={() => bulk(s)}
              className={`rounded-full border px-3 py-1 text-xs ${TONE[STAGE_META[s].tone]} disabled:opacity-50`}
            >
              {STAGE_META[s].short}
            </button>
          ))}
          <button onClick={() => setSelected(new Set())} className="ml-auto text-xs text-muted hover:text-ink">
            Cancel
          </button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className={`w-full min-w-[960px] table-fixed border-collapse text-sm ${pending ? "opacity-60" : ""}`}>
          <colgroup>
            <col className="w-11" />
            <col />
            <col className="w-[150px]" />
            <col className="w-[104px]" />
            <col className="w-[84px]" />
            <col className="w-[70px]" />
            <col className="w-[86px]" />
            <col className="w-[62px]" />
            <col className="w-[118px]" />
            <col className="w-10" />
          </colgroup>
          <thead>
            <tr className="border-y border-line text-left text-[13px] text-ink">
              <th className="py-3 pr-1 pl-5">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={all}
                  onChange={() => setSelected(all ? new Set() : new Set(ids))}
                  className="size-4 rounded accent-ink"
                />
              </th>
              <th className="border-r border-line px-3 py-3 font-medium whitespace-nowrap">
                {sortable ? (
                  <span className="flex gap-3">
                    <SortLink label="Role" k="new" />
                    <SortLink label="Company" k="company" />
                  </span>
                ) : (
                  "Role"
                )}
              </th>
              <SortTh label="Category" k={sortable ? "category" : undefined} />
              <SortTh label="Country" k={sortable ? "country" : undefined} />
              <SortTh label="Start" k={sortable ? "start" : undefined} />
              <SortTh label="Opens" k={sortable ? "opens" : undefined} />
              <SortTh label="Closes" k={sortable ? "closes" : undefined} />
              <SortTh label="Source" />
              <SortTh label="Stage" k={sortable ? "stage" : undefined} />
              <th className="px-1 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={`border-b border-line align-middle ${selected.has(r.id) ? "bg-soft" : "hover:bg-[#fafafb]"} ${r.is_open ? "" : "opacity-70"}`}>
                <td className="py-2.5 pr-1 pl-5">
                  <input
                    type="checkbox"
                    aria-label={`Select ${r.title}`}
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                    className="size-4 rounded accent-ink"
                  />
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <CompanyAvatar name={r.company} />
                    <div className="min-w-0">
                      <Link href={`/jobs/${r.id}`} className="line-clamp-1 leading-snug font-medium hover:underline" title={r.title}>
                        {r.title}
                      </Link>
                      <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted">
                        {r.is_new && <NewBadge />}
                        <StatusPill open={r.is_open} closedAt={r.closed_at} closes={r.closes_at} />
                        {r.company_id ? (
                          <Link href={`/companies/${r.company_id}`} className="shrink-0 font-medium text-ink/75 hover:underline" title={r.company}>
                            {r.company.length > 34 ? `${r.company.slice(0, 32)}…` : r.company}
                          </Link>
                        ) : (
                          <span className="shrink-0 text-ink/75">{r.company}</span>
                        )}
                        {r.locations.length > 0 && <span className="truncate">· {r.locations.join(", ")}</span>}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <Tag className="max-w-full truncate" title={r.category}>
                    {r.category}
                  </Tag>
                  <div className="mt-0.5 truncate text-[11px] text-muted" title={[r.job_type, r.subcategory].filter(Boolean).join(" · ")}>
                    {r.job_type}
                    {r.subcategory && r.subcategory !== r.category ? ` · ${r.subcategory}` : ""}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-[13px]" title={r.countries.join(", ")}>
                  {r.countries.length ? (
                    <span className="block truncate">
                      {r.countries[0] === "United Kingdom" ? "UK" : r.countries[0]}
                      {r.countries.length > 1 && <span className="text-muted"> +{r.countries.length - 1}</span>}
                    </span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td
                  className={`truncate px-3 py-2.5 text-[13px] ${r.start_estimated ? "text-muted italic" : ""}`}
                  title={r.start_estimated ? `${r.start_period} (estimated from the title or programme type)` : (r.start_period ?? "")}
                >
                  {r.start_period ?? <span className="text-muted not-italic">—</span>}
                </td>
                <td className="px-3 py-2.5 text-[13px] whitespace-nowrap text-ink/80">{fmtShort(r.opens_at)}</td>
                <td className="px-3 py-2.5 text-[13px]">
                  <ClosesCell closes={r.closes_at} rolling={r.rolling} open={r.is_open} short />
                </td>
                <td className="px-3 py-2.5">
                  <SourceDots sources={r.sources} />
                </td>
                <td className="px-2 py-2.5">
                  <StageSelect id={r.id} stage={r.stage} />
                </td>
                <td className="px-1 py-2.5">
                  <RowMenu row={r} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
