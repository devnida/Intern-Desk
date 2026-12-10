"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { CatalogJob } from "@/lib/catalog";
import { makeCtx, toRow } from "@/lib/job-logic";
import { hideCompany, saveCompanyNotes, unhideCompany, useHydrated, useLocalData } from "@/lib/local-store";
import { JobsTable } from "@/components/jobs-table";
import { Empty, Skeleton } from "@/components/ui";
import { inputCls } from "../../jobs/[id]/detail-form";

export function CompanyNotes({ id }: { id: number }) {
  const saved = useLocalData().companyNotes[String(id)] ?? "";
  const hydrated = useHydrated();
  const [edit, setEdit] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  if (!hydrated) return <Skeleton rows={3} />;
  const value = edit ?? saved;
  const dirty = edit !== null && edit !== saved;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        saveCompanyNotes(id, value);
        setEdit(null);
        setMessage("Saved in this browser");
      }}
      className="space-y-2"
    >
      <label className="block">
        <span className="mb-1 block text-sm font-semibold">Notes on this company</span>
        <textarea
          value={value}
          onChange={(e) => {
            setMessage(null);
            setEdit(e.target.value);
          }}
          maxLength={10000}
          rows={6}
          placeholder="People you know there, culture, interview process, what they asked…"
          className={`${inputCls} resize-y leading-relaxed`}
        />
      </label>
      <div className="flex items-center gap-3">
        <button disabled={!dirty} className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-40">
          Save
        </button>
        {message && !dirty && <span className="text-sm text-emerald-700">{message}</span>}
      </div>
    </form>
  );
}

export function HideToggle({ id, name }: { id: number; name: string }) {
  const hidden = String(id) in useLocalData().hidden.companies;
  return (
    <button
      onClick={() => (hidden ? unhideCompany(id) : hideCompany(id, name))}
      className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-muted hover:bg-soft hover:text-ink"
    >
      {hidden ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
      {hidden ? "Unhide company" : "Hide company"}
    </button>
  );
}

/** "· 3 you acted on" */
export function ActedOn({ ids }: { ids: number[] }) {
  const apps = useLocalData().apps;
  const n = ids.filter((id) => apps[String(id)] && apps[String(id)].stage !== "new").length;
  return n ? <> · {n} you acted on</> : null;
}

export function CompanyRoles({ jobs, newSince }: { jobs: CatalogJob[]; newSince: string }) {
  const local = useLocalData();
  const hydrated = useHydrated();
  const rows = useMemo(() => {
    const ctx = makeCtx(newSince, local);
    const all = jobs.map((j) => toRow(j, ctx));
    // open roles first, newest first
    return all.sort((a, b) => Number(b.is_open) - Number(a.is_open) || (a.first_seen < b.first_seen ? 1 : a.first_seen > b.first_seen ? -1 : 0));
  }, [jobs, newSince, local]);
  if (!hydrated) return <Skeleton rows={4} />;
  if (!rows.length) return <Empty>No roles listed right now. The HR email and careers page above still work for speculative applications.</Empty>;
  return <JobsTable rows={rows} sortable={false} />;
}
