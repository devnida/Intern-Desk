"use client";

import { useState } from "react";
import { saveDetails, setStages, useLocalData, type JobSnap } from "@/lib/local-store";
import { zurichDay } from "@/lib/dates";
import { STAGES, STAGE_META } from "@/lib/meta";
import { TONE } from "@/components/ui";

export const inputCls =
  "w-full rounded-lg border border-line px-3 py-2 text-sm outline-none hover:border-gray-bd focus:border-accent focus:ring-2 focus:ring-accent/15";

type Fields = { applied_on: string; follow_up: string; contact: string; notes: string };

/** Stage (saved on click) and the editable details (saved with the button). */
export function DetailForm({ id, snap }: { id: number; snap: JobSnap | null }) {
  const local = useLocalData();
  const app = local.apps[String(id)];
  const stage = app?.stage ?? "new";
  const saved: Fields = {
    applied_on: zurichDay(app?.applied_at) ?? "",
    follow_up: app?.follow_up ?? "",
    contact: app?.contact ?? "",
    notes: app?.notes ?? "",
  };
  // only what the visitor typed; everything else follows the saved data (also from other tabs)
  const [edits, setEdits] = useState<Partial<Fields>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const value = (k: keyof Fields) => edits[k] ?? saved[k];
  const edit = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setMessage(null);
    setEdits((s) => ({ ...s, [k]: e.target.value }));
  };
  const dirty = (Object.keys(edits) as (keyof Fields)[]).some((k) => edits[k] !== saved[k]);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = saveDetails(id, snap, {
      stage,
      applied_on: value("applied_on"),
      follow_up: value("follow_up"),
      contact: value("contact"),
      notes: value("notes"),
    });
    setEdits({});
    setMessage(ok ? { ok, text: "Saved in this browser" } : { ok, text: "Not saved: this browser refused to store it" });
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Stage</legend>
        <div className="flex flex-wrap gap-1.5">
          {STAGES.map((s) => (
            <label key={s} className="cursor-pointer">
              <input
                type="radio"
                name="stage"
                value={s}
                checked={stage === s}
                onChange={() => setStages([{ id, snap }], s)}
                className="peer sr-only"
              />
              <span
                className={`inline-block rounded-full border px-2.5 py-1 text-xs opacity-70 peer-checked:opacity-100 peer-checked:ring-2 peer-checked:ring-ink/70 peer-focus-visible:ring-2 ${TONE[STAGE_META[s].tone]}`}
              >
                {STAGE_META[s].short}
              </span>
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-muted">Saved as soon as you pick one.</p>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Applied on</span>
          <input type="date" value={value("applied_on")} onChange={edit("applied_on")} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Follow-up / reminder</span>
          <input type="date" value={value("follow_up")} onChange={edit("follow_up")} className={inputCls} />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">Contact</span>
        <input value={value("contact")} onChange={edit("contact")} maxLength={500} placeholder="Recruiter name, email…" className={inputCls} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">Notes</span>
        <textarea
          value={value("notes")}
          onChange={edit("notes")}
          maxLength={10000}
          rows={7}
          placeholder="Why this role, what you sent, interview questions…"
          className={`${inputCls} resize-y leading-relaxed`}
        />
      </label>
      <div className="flex items-center gap-3">
        <button disabled={!dirty} className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-40">
          Save
        </button>
        {message && !dirty && (
          <span role="status" className={`text-sm ${message.ok ? "text-emerald-700" : "text-red-600"}`}>
            {message.text}
          </span>
        )}
        {dirty && <span className="text-xs text-muted">Unsaved changes</span>}
      </div>
    </form>
  );
}
