"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CalendarCheck, Briefcase, KanbanSquare, Building2, RefreshCw, HardDrive, Layers, TriangleAlert } from "lucide-react";
import { SOURCE_META, type SourceId } from "@/lib/meta";
import { trackerCounts } from "@/lib/job-logic";
import { useDesk } from "@/lib/use-desk";
import { useSaveProblem } from "@/lib/local-store";

const NAV = [
  { href: "/", label: "Today", icon: CalendarCheck },
  { href: "/jobs", label: "Roles", icon: Briefcase },
  { href: "/applications", label: "Applications", icon: KanbanSquare },
  { href: "/companies", label: "Companies", icon: Building2 },
];
const NAV2 = [
  { href: "/trackers", label: "Sync status", icon: RefreshCw },
  { href: "/settings", label: "Your data", icon: HardDrive },
];

export type TrackerCounts = {
  all: { open: number; fresh: number };
  sources: { source: SourceId; open: number; fresh: number }[];
};

function NavLink({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Briefcase; active: boolean }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition ${
        active ? "bg-[#ebecef] font-medium text-ink" : "text-muted hover:bg-[#efeff2] hover:text-ink"
      }`}
    >
      <Icon className="size-[18px]" strokeWidth={1.6} />
      {label}
    </Link>
  );
}

export function Sidebar() {
  const { desk } = useDesk();
  const counts: TrackerCounts | null = desk ? trackerCounts(desk.rows, desk.ctx) : null;
  const saveProblem = useSaveProblem();
  const path = usePathname();
  const sp = useSearchParams();
  const src = path === "/jobs" ? (sp.get("src") ?? "") : null;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  const trackerRow = (key: string, label: string, color: string | null, n: number | undefined) => {
    const on = key !== "" && src === key;
    return (
      <Link
        key={key || "all"}
        href={key ? `/jobs?src=${key}` : "/jobs"}
        aria-current={on ? "page" : undefined}
        className={`flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] whitespace-nowrap transition ${
          on ? "bg-[#ebecef] font-medium text-ink" : "text-muted hover:bg-[#efeff2] hover:text-ink"
        }`}
      >
        {color ? (
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
        ) : (
          <Layers className="size-3.5 shrink-0" strokeWidth={1.8} />
        )}
        <span className="flex-1 truncate">{label}</span>
        <span className="text-xs tabular-nums text-muted">{n ?? "·"}</span>
      </Link>
    );
  };

  return (
    <aside className="flex shrink-0 flex-col justify-between bg-sidebar px-4 py-4 md:w-56 md:py-6">
      <div>
        <Link href="/" className="mb-3 flex items-center gap-2 px-2 md:mb-8">
          <span className="flex size-7 items-center justify-center rounded-md bg-ink text-sm font-bold text-white">I</span>
          <span className="text-lg font-semibold">Intern Desk</span>
        </Link>
        <nav className="no-scrollbar flex gap-1 overflow-x-auto md:flex-col">
          {NAV.map((n) => (
            <NavLink key={n.href} {...n} active={active(n.href) && !(n.href === "/jobs" && src)} />
          ))}
        </nav>

        <div className="mt-7 hidden md:block">
          <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-muted uppercase">Trackers</p>
          <div className="flex gap-1 overflow-x-auto md:flex-col">
            {trackerRow("", "All trackers", null, counts?.all.open)}
            {(counts?.sources ?? Object.keys(SOURCE_META).map((s) => ({ source: s as SourceId, open: undefined }))).map((s) =>
              trackerRow(s.source, SOURCE_META[s.source].label, SOURCE_META[s.source].color, s.open),
            )}
          </div>
          <p className="mt-1.5 hidden px-3 text-[11px] leading-snug text-muted md:block">Open roles per tracker.</p>
        </div>

        <nav className="no-scrollbar mt-1 flex gap-1 overflow-x-auto md:mt-7 md:flex-col">
          {NAV2.map((n) => (
            <NavLink key={n.href} {...n} active={active(n.href)} />
          ))}
        </nav>
      </div>
      {saveProblem ? (
        <p role="alert" className="mt-4 flex gap-2 rounded-lg border border-orange-bd bg-orange-bg px-3 py-2 text-[11px] leading-snug text-[#9a3b12] md:mt-6">
          <TriangleAlert className="size-3.5 shrink-0" /> {saveProblem}: your changes are lost when you close this tab.
        </p>
      ) : (
        <p className="mt-4 hidden px-3 text-[11px] leading-snug text-muted md:mt-6 md:block">
          No account needed: your stages and notes are saved in this browser only.{" "}
          <Link href="/settings" className="underline underline-offset-2 hover:text-ink">
            Back up
          </Link>
        </p>
      )}
    </aside>
  );
}
