import type { ReactNode } from "react";
import { SOURCE_META, STAGE_META, isSource, type Stage } from "@/lib/meta";

export const TONE: Record<string, string> = {
  rose: "bg-rose-bg border-rose-bd",
  violet: "bg-violet-bg border-violet-bd",
  cyan: "bg-cyan-bg border-cyan-bd",
  lavender: "bg-lavender-bg border-lavender-bd",
  green: "bg-green-bg border-green-bd",
  orange: "bg-orange-bg border-orange-bd",
  gray: "bg-gray-bg border-gray-bd",
};

export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-5 md:px-6">
      <div>
        <h1 className="text-xl font-semibold md:text-2xl">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </header>
  );
}

export function Tag({ children, title, className = "" }: { children: ReactNode; title?: string; className?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center rounded-md border border-line bg-panel px-1.5 py-0.5 text-[11px] whitespace-nowrap text-ink/80 ${className}`}
    >
      {children}
    </span>
  );
}

export function NewBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-accent px-1.5 py-px text-[10px] font-semibold tracking-wide text-white uppercase">
      New
    </span>
  );
}

export function StageBadge({ stage }: { stage: Stage }) {
  const m = STAGE_META[stage];
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs whitespace-nowrap ${TONE[m.tone]}`}>{m.short}</span>;
}

export function SourceDot({ source, className = "" }: { source: string; className?: string }) {
  const color = isSource(source) ? SOURCE_META[source].color : "#9aa0ad";
  return <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${className}`} style={{ background: color }} />;
}

export function sourceLabel(s: string) {
  return isSource(s) ? SOURCE_META[s].short : s;
}

/** Compact tracker indicator for tables: coloured dots with the names on hover. */
export function SourceDots({ sources }: { sources: string }) {
  const list = (sources ?? "").split(",").filter(Boolean);
  return (
    <span className="flex flex-wrap items-center gap-1" title={list.map(sourceLabel).join(", ")}>
      {list.map((s) => (
        <SourceDot key={s} source={s} className="size-2.5" />
      ))}
      {list.length === 1 && <span className="truncate text-[11px] text-muted">{sourceLabel(list[0]).split(" ")[0]}</span>}
    </span>
  );
}

export function SourceChips({ sources }: { sources: string }) {
  const list = (sources ?? "").split(",").filter(Boolean);
  return (
    <div className="flex flex-col gap-0.5">
      {list.map((s) => (
        <span key={s} className="flex items-center gap-1.5 text-xs whitespace-nowrap text-ink/80">
          <SourceDot source={s} /> {sourceLabel(s)}
        </span>
      ))}
    </div>
  );
}

const AVATAR_COLORS = ["#2f6bff", "#14a3c7", "#7b5cf0", "#e0566f", "#1f9d55", "#e5862f", "#0f766e", "#9333ea"];

export function CompanyAvatar({ name, size = "sm" }: { name: string; size?: "sm" | "lg" }) {
  const clean = (name || "?").replace(/^(the|die|der)\s+/i, "");
  let h = 0;
  for (const ch of clean) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const initials = clean
    .split(/[\s\-–&]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${size === "lg" ? "size-10 text-sm" : "size-7 text-[11px]"}`}
      style={{ background: AVATAR_COLORS[h % AVATAR_COLORS.length] }}
      aria-hidden
    >
      {initials || "?"}
    </span>
  );
}

const dtf = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Europe/Zurich" });
const dtfShort = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", timeZone: "Europe/Zurich" });
const dtfTime = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Zurich",
});

const toDate = (v: string) => new Date(v.length === 10 ? `${v}T12:00:00Z` : v);

export function fmtDate(v: string | null | undefined) {
  if (!v) return "—";
  const d = toDate(v);
  return Number.isNaN(d.getTime()) ? v : dtf.format(d);
}

/** Short date; the year only when it isn't the current one. */
export function fmtDay(v: string | null | undefined) {
  if (!v) return "—";
  const d = toDate(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.getUTCFullYear() === new Date().getUTCFullYear() ? dtfShort.format(d) : dtf.format(d);
}

/** "14 Jan" (or "Jan 26" for other years): fits narrow table columns. */
export function fmtShort(v: string | null | undefined) {
  if (!v) return "—";
  const d = toDate(v);
  if (Number.isNaN(d.getTime())) return v;
  if (d.getUTCFullYear() === new Date().getUTCFullYear()) return dtfShort.format(d);
  return `${d.toLocaleString("en-GB", { month: "short", timeZone: "Europe/Zurich" })} ${String(d.getUTCFullYear()).slice(2)}`;
}

export function fmtDateTime(v: string | null | undefined) {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : dtfTime.format(d);
}

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit" });
/** Today's date in Zurich as YYYY-MM-DD (not UTC). */
export function zurichToday() {
  return ymd.format(new Date());
}

export function daysFromToday(v: string | null | undefined): number | null {
  if (!v) return null;
  const d = toDate(v.slice(0, 10)).getTime();
  const today = toDate(zurichToday()).getTime();
  return Math.round((d - today) / 86400000);
}

export function relDays(v: string | null | undefined) {
  const days = daysFromToday(v);
  if (days === null) return "";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} d` : `${-days} d ago`;
}

/** Closing date cell: date + urgency colour. */
export function ClosesCell({ closes, rolling, open, short }: { closes: string | null; rolling: boolean | null; open: boolean; short?: boolean }) {
  if (!closes) return <span className="text-xs text-muted">{rolling ? "Rolling" : "—"}</span>;
  const d = daysFromToday(closes) ?? 99;
  const cls = d < 0 ? "text-muted line-through" : d <= 3 ? "font-semibold text-[#b42318]" : d <= 10 ? "font-medium text-[#b4541f]" : "";
  return (
    <span className="whitespace-nowrap">
      <span className={cls}>{short ? fmtShort(closes) : fmtDay(closes)}</span>
      {open && d >= 0 && d <= 14 && <span className="block text-[11px] text-muted">{relDays(closes)}</span>}
    </span>
  );
}

export const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  closed: "Closed",
  deadline: "Deadline passed",
  start_passed: "Start passed",
};

const STATUS_HINT: Record<string, string> = {
  closed: "No tracker lists this role any more",
  deadline: "The application deadline has passed",
  start_passed: "The internship should already have started; the posting is probably stale",
};

export function StatusPill({ status }: { status: string }) {
  if (status === "open") return null;
  return (
    <span
      title={STATUS_HINT[status]}
      className="inline-flex shrink-0 items-center rounded-full border border-gray-bd bg-gray-bg px-1.5 py-px text-[10px] font-medium whitespace-nowrap text-muted uppercase"
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-6 py-12 text-center text-sm text-muted">{children}</div>;
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="animate-pulse space-y-3 p-6" aria-busy>
      <div className="h-7 w-48 rounded-md bg-soft" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 rounded-md bg-soft" />
      ))}
    </div>
  );
}

export { STAGE_META };
