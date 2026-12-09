import Link from "next/link";
import { ArrowUpRight, Sparkles, Heart, Send, MessagesSquare, Trophy, XCircle, Archive } from "lucide-react";
import { STAGES, STAGE_META, type Stage } from "@/lib/meta";

const ICONS: Record<Stage, typeof Sparkles> = {
  new: Sparkles,
  interested: Heart,
  applied: Send,
  interview: MessagesSquare,
  offer: Trophy,
  rejected: XCircle,
  discarded: Archive,
};

export function StageCards({
  counts,
  active,
  hrefFor,
}: {
  counts: Record<Stage, number>;
  active: Stage | "all";
  hrefFor: (stage: Stage | "all") => string;
}) {
  return (
    <div className="flex overflow-x-auto pb-1">
      {STAGES.map((s) => {
        const Icon = ICONS[s];
        const on = active === s;
        const tone = STAGE_META[s].tone;
        return (
          <Link
            key={s}
            href={hrefFor(on ? "all" : s)}
            aria-current={on ? "true" : undefined}
            className={`stage-card group min-w-[136px] flex-1 py-2.5 transition ${on ? "" : "hover:brightness-[0.97]"}`}
            style={{ "--bg": `var(--tone-${tone}-bg)`, "--bd": `var(--tone-${tone}-bd)` } as React.CSSProperties}
          >
            <div className="flex items-center justify-between gap-2 text-xs text-ink/80">
              <span className="flex items-center gap-1.5">
                <Icon className="size-3.5" strokeWidth={1.8} />
                {STAGE_META[s].label}
              </span>
              <ArrowUpRight className="size-3.5 rounded-full border border-current p-[1px] opacity-60" />
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{String(counts[s]).padStart(2, "0")}</div>
          </Link>
        );
      })}
    </div>
  );
}
