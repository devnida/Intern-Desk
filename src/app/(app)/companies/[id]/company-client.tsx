"use client";

import { useActionState, useTransition } from "react";
import { Eye, EyeOff } from "lucide-react";
import { hideCompany, saveCompanyNotes, unhideCompany } from "@/app/actions";
import { inputCls } from "../../jobs/[id]/detail-form";

export function CompanyNotes({ id, notes }: { id: number; notes: string }) {
  const [state, action, pending] = useActionState(saveCompanyNotes.bind(null, id), undefined);
  return (
    <form action={action} className="space-y-2">
      <label className="block">
        <span className="mb-1 block text-sm font-semibold">Notes on this company</span>
        <textarea
          name="notes"
          defaultValue={notes}
          rows={6}
          placeholder="People you know there, culture, interview process, what they asked…"
          className={`${inputCls} resize-y leading-relaxed`}
        />
      </label>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
        {state?.message && <span className="text-sm text-emerald-700">{state.message}</span>}
      </div>
    </form>
  );
}

export function HideToggle({ id, hidden }: { id: number; hidden: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() => start(() => (hidden ? unhideCompany(id) : hideCompany(id)))}
      className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-muted hover:bg-soft hover:text-ink disabled:opacity-50"
    >
      {hidden ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
      {hidden ? "Unhide company" : "Hide company"}
    </button>
  );
}
