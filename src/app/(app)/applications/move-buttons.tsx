"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { setStages, snapOf } from "@/lib/local-store";
import type { JobRow } from "@/lib/catalog";
import { STAGE_META, type Stage } from "@/lib/meta";

const FLOW: Stage[] = ["interested", "applied", "interview", "offer"];

export function MoveButtons({ row, stage }: { row: JobRow; stage: Stage }) {
  const i = FLOW.indexOf(stage);
  const prev = i > 0 ? FLOW[i - 1] : null;
  const next = i >= 0 && i < FLOW.length - 1 ? FLOW[i + 1] : null;
  const go = (s: Stage) => setStages([{ id: row.id, snap: snapOf(row) }], s);
  const btn = "flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs hover:bg-soft";
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {prev && (
        <button onClick={() => go(prev)} className={btn} aria-label={`Back to ${STAGE_META[prev].short}`}>
          <ChevronLeft className="size-3" /> {STAGE_META[prev].short}
        </button>
      )}
      {next && (
        <button onClick={() => go(next)} className={btn}>
          {STAGE_META[next].short} <ChevronRight className="size-3" />
        </button>
      )}
      {stage === "rejected" ? (
        <button onClick={() => go("applied")} className={btn}>
          Reopen
        </button>
      ) : (
        <button onClick={() => go("rejected")} className={`${btn} text-[#9a3b12]`}>
          <X className="size-3" /> Rejected
        </button>
      )}
    </div>
  );
}
