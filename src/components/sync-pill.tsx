"use client";

import Link from "next/link";
import { useCatalog } from "@/lib/use-desk";
import { fmtDateTime } from "./ui";

/** "Synced 09 Dec, 06:12" (orange when a tracker failed, red when stale > 36h). */
export function SyncPill() {
  const { catalog } = useCatalog();
  if (!catalog) return <span className="h-9 w-44 animate-pulse rounded-full bg-soft" aria-hidden />;
  const s = catalog.sync;
  const tone = s.stale
    ? "border-[#f3a9b6] bg-rose-bg text-[#9f1d35]"
    : s.failing.length
      ? "border-orange-bd bg-orange-bg text-[#9a3b12]"
      : "border-green-bd bg-green-bg text-[#1d6b34]";
  const text = !s.finished
    ? "Never synced"
    : `Synced ${fmtDateTime(s.finished)}${s.failing.length ? ` · ${s.failing.length} tracker${s.failing.length > 1 ? "s" : ""} failed` : ""}`;
  return (
    <Link href="/trackers" className={`flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium ${tone}`}>
      <span className="size-1.5 rounded-full bg-current" />
      {text}
    </Link>
  );
}
