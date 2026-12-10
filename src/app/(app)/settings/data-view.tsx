"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Download, Upload, Trash2, ShieldCheck } from "lucide-react";
import { CATEGORIES } from "@/lib/meta";
import {
  clearAll,
  exportBackup,
  hideCategory,
  parseBackup,
  restoreBackup,
  type LocalData,
  unhideCategory,
  unhideCompany,
  useHydrated,
  useLocalData,
} from "@/lib/local-store";
import { download } from "@/lib/csv";
import { zurichToday } from "@/lib/dates";
import { Empty, Skeleton, fmtDate } from "@/components/ui";

const btn = "flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm hover:bg-soft";

function Backup() {
  const data = useLocalData();
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, setPending] = useState<LocalData | null>(null);
  const tracked = Object.values(data.apps).filter((a) => a.stage !== "new").length;
  const notes = Object.values(data.apps).filter((a) => a.notes).length + Object.keys(data.companyNotes).length;
  const hidden = Object.keys(data.hidden.companies).length + Object.keys(data.hidden.categories).length;

  const apply = (backup: LocalData) => {
    setPending(null);
    const n = Object.keys(backup.apps).length;
    setMessage(
      restoreBackup(backup)
        ? { ok: true, text: `Restored: ${n} ${n === 1 ? "role" : "roles"} with your stages and notes.` }
        : { ok: false, text: "This browser refused to save the backup" },
    );
  };

  const restore = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (f.size > 5_000_000) throw new Error("This file is too big to be an Intern Desk backup");
      const backup = parseBackup(await f.text());
      if (tracked + notes + hidden > 0) {
        setMessage(null);
        setPending(backup);
      } else apply(backup);
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Couldn't read the file" });
    } finally {
      if (file.current) file.current.value = "";
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-line lg:col-span-2">
      <h2 className="flex items-center gap-2 border-b border-line px-5 py-3 text-sm font-semibold">
        <ShieldCheck className="size-4" /> Stored in this browser
      </h2>
      <div className="space-y-4 px-5 py-4 text-sm">
        <p className="text-muted">
          There are no accounts: <strong className="font-medium text-ink">{tracked}</strong> roles with a stage,{" "}
          <strong className="font-medium text-ink">{notes}</strong> notes and <strong className="font-medium text-ink">{hidden}</strong> hidden
          items live only in this browser&apos;s storage and are never sent to the server. Clearing your browsing data deletes them, so download a
          backup now and then; restore it here or on another device.
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => download(`intern-desk-backup-${zurichToday()}.json`, exportBackup(), "application/json")} className={btn}>
            <Download className="size-4" /> Download backup
          </button>
          <button onClick={() => file.current?.click()} className={btn}>
            <Upload className="size-4" /> Restore from backup
          </button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => restore(e.target.files?.[0])} />
          {confirmClear ? (
            <span className="flex items-center gap-2">
              <button
                onClick={() => {
                  clearAll();
                  setConfirmClear(false);
                  setMessage({ ok: true, text: "Everything was deleted from this browser." });
                }}
                className={`${btn} border-[#f3a9b6] bg-rose-bg text-[#9f1d35] hover:bg-rose-bg`}
              >
                <Trash2 className="size-4" /> Yes, delete everything
              </button>
              <button onClick={() => setConfirmClear(false)} className="text-sm text-muted hover:text-ink">
                Cancel
              </button>
            </span>
          ) : (
            <button onClick={() => setConfirmClear(true)} className={`${btn} text-muted`}>
              <Trash2 className="size-4" /> Delete my data
            </button>
          )}
        </div>
        {pending ? (
          <p className="flex flex-wrap items-center gap-2">
            <span>
              Replace what is stored here now with the {Object.keys(pending.apps).length} roles in this backup? Download a backup first if
              you may need the current data.
            </span>
            <button onClick={() => apply(pending)} className={`${btn} border-[#f3a9b6] bg-rose-bg text-[#9f1d35] hover:bg-rose-bg`}>
              Replace
            </button>
            <button onClick={() => setPending(null)} className="text-sm text-muted hover:text-ink">
              Cancel
            </button>
          </p>
        ) : (
          <p className="text-xs text-muted">Restoring replaces what is stored here now.</p>
        )}
        {message && (
          <p role="status" className={message.ok ? "text-emerald-700" : "text-red-600"}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}

function Hidden() {
  const data = useLocalData();
  const categories = Object.entries(data.hidden.categories).sort(([a], [b]) => a.localeCompare(b));
  const companies = Object.entries(data.hidden.companies).sort(([, a], [, b]) => a.label.toLowerCase().localeCompare(b.label.toLowerCase()));
  const free = CATEGORIES.filter((c) => !(c in data.hidden.categories));
  const [pick, setPick] = useState("");
  const unhideBtn = "rounded-md border border-line px-2 py-1 text-xs text-muted hover:bg-soft hover:text-ink";
  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-line">
        <h2 className="border-b border-line px-5 py-3 text-sm font-semibold">Hidden categories ({categories.length})</h2>
        {free.length > 0 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              hideCategory(pick || free[0]);
              setPick("");
            }}
            className="flex gap-2 border-b border-line px-5 py-3"
          >
            <select
              value={pick || free[0]}
              onChange={(e) => setPick(e.target.value)}
              aria-label="Category to hide"
              className="h-9 flex-1 rounded-lg border border-line bg-panel px-2 text-sm"
            >
              {free.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button className="h-9 rounded-lg bg-ink px-3 text-sm font-medium text-white hover:bg-black">Hide</button>
          </form>
        )}
        {categories.length ? (
          <ul>
            {categories.map(([c]) => (
              <li key={c} className="flex items-center justify-between border-b border-line px-5 py-2.5 text-sm last:border-b-0">
                {c}
                <button onClick={() => unhideCategory(c)} className={unhideBtn}>
                  Unhide
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No hidden categories.</Empty>
        )}
      </section>
      <section className="overflow-hidden rounded-2xl border border-line">
        <h2 className="border-b border-line px-5 py-3 text-sm font-semibold">Hidden companies ({companies.length})</h2>
        {companies.length ? (
          <ul>
            {companies.map(([id, h]) => (
              <li key={id} className="flex items-center justify-between gap-3 border-b border-line px-5 py-2.5 text-sm last:border-b-0">
                <Link href={`/companies/${id}`} className="hover:underline">
                  {h.label}
                </Link>
                <span className="ml-auto text-xs text-muted">{fmtDate(h.at)}</span>
                <button onClick={() => unhideCompany(Number(id))} className={unhideBtn}>
                  Unhide
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No hidden companies. Use the ⋮ menu on any role to hide its company.</Empty>
        )}
      </section>
      <p className="text-xs text-muted lg:col-span-2">
        Hidden roles disappear from Today, Roles and the tracker counts. Roles you already moved to a stage (Interested, Applied…) always stay
        visible. Tick “Show hidden” in the Roles filters to see everything.
      </p>
    </>
  );
}

export function DataView() {
  if (!useHydrated()) return <Skeleton rows={6} />;
  return (
    <div className="grid gap-6 px-5 py-6 md:px-6 lg:grid-cols-2">
      <Backup />
      <Hidden />
    </div>
  );
}
