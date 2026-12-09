"use client";

import { useOptimistic, useTransition } from "react";
import { toggleChecklist } from "@/app/actions";
import { CHECKLIST, type Requirement, type Requirements } from "@/lib/meta";

const REQ_LABEL: Record<Requirement, { text: string; cls: string }> = {
  required: { text: "required", cls: "bg-orange-bg text-[#9a3b12] border-orange-bd" },
  optional: { text: "optional", cls: "bg-soft text-muted border-line" },
  no: { text: "not needed", cls: "bg-soft text-muted border-line" },
};

export function Checklist({
  id,
  checklist,
  requirements,
}: {
  id: number;
  checklist: Record<string, boolean>;
  requirements: Requirements | null;
}) {
  const [state, setOptimistic] = useOptimistic(checklist, (s, [k, v]: [string, boolean]) => ({ ...s, [k]: v }));
  const [, start] = useTransition();
  const done = CHECKLIST.filter((c) => state[c.key]).length;
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">Application checklist</h3>
        <span className="text-xs text-muted tabular-nums">
          {done}/{CHECKLIST.length}
        </span>
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
        {CHECKLIST.map((c) => {
          const req = requirements?.[c.key as keyof Requirements];
          return (
            <li key={c.key}>
              <label className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-sm hover:bg-soft">
                <input
                  type="checkbox"
                  checked={Boolean(state[c.key])}
                  onChange={(e) => {
                    const v = e.target.checked;
                    start(async () => {
                      setOptimistic([c.key, v]);
                      await toggleChecklist(id, c.key, v);
                    });
                  }}
                  className="size-4 accent-ink"
                />
                <span className={state[c.key] ? "text-muted line-through" : ""}>{c.label}</span>
                {req && <span className={`ml-auto rounded-full border px-1.5 py-px text-[10px] ${REQ_LABEL[req].cls}`}>{REQ_LABEL[req].text}</span>}
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-muted">
        {requirements ? "“Required / optional” comes from the tracker." : "This tracker doesn't say which documents are needed."}
      </p>
    </section>
  );
}
