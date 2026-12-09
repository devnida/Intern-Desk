"use client";

import { useActionState } from "react";
import { saveDetails } from "@/app/actions";
import { STAGES, STAGE_META, type Stage } from "@/lib/meta";
import { TONE } from "@/components/ui";

export const inputCls =
  "w-full rounded-lg border border-line px-3 py-2 text-sm outline-none hover:border-gray-bd focus:border-accent focus:ring-2 focus:ring-accent/15";

export function DetailForm({
  id,
  initial,
}: {
  id: number;
  initial: { stage: Stage; notes: string; contact: string; follow_up: string; applied_at: string };
}) {
  const [state, action, pending] = useActionState(saveDetails.bind(null, id), undefined);
  return (
    <form action={action} className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Stage</legend>
        <div className="flex flex-wrap gap-1.5">
          {STAGES.map((s) => (
            <label key={s} className="cursor-pointer">
              <input type="radio" name="stage" value={s} defaultChecked={initial.stage === s} className="peer sr-only" />
              <span
                className={`inline-block rounded-full border px-2.5 py-1 text-xs opacity-70 peer-checked:opacity-100 peer-checked:ring-2 peer-checked:ring-ink/70 peer-focus-visible:ring-2 ${TONE[STAGE_META[s].tone]}`}
              >
                {STAGE_META[s].short}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Applied on</span>
          <input type="date" name="applied_at" defaultValue={initial.applied_at} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Follow-up / reminder</span>
          <input type="date" name="follow_up" defaultValue={initial.follow_up} className={inputCls} />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">Contact</span>
        <input name="contact" defaultValue={initial.contact} placeholder="Recruiter name, email…" className={inputCls} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">Notes</span>
        <textarea
          name="notes"
          defaultValue={initial.notes}
          rows={7}
          placeholder="Why this role, what you sent, interview questions…"
          className={`${inputCls} resize-y leading-relaxed`}
        />
      </label>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
        {state?.message && (
          <span role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}
