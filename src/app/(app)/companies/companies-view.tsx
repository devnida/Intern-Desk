"use client";

import Link from "next/link";
import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Mail, EyeOff } from "lucide-react";
import { hrefWith } from "@/lib/filters";
import { SOURCES, SOURCE_META, isSource } from "@/lib/meta";
import { useDesk } from "@/lib/use-desk";
import { CompanyAvatar, Empty, LoadError, Skeleton, SourceDot } from "@/components/ui";
import { Pagination } from "@/components/pagination";

const COMPANY_PAGE = 40;

export function CompaniesView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const sp = useMemo(() => Object.fromEntries(params), [params]);
  const qs = (sp.q ?? "").slice(0, 100);
  const open = sp.open !== "0";
  const src = isSource(sp.src) ? sp.src : "";
  const page = Math.max(1, Math.min(1000, Math.floor(Number(sp.page) || 1)));
  const { desk, error, retry } = useDesk();

  const all = useMemo(() => {
    if (!desk) return null;
    const stats = new Map<number, { open_roles: number; applied: number; interested: number }>();
    const get = (id: number) => stats.get(id) ?? stats.set(id, { open_roles: 0, applied: 0, interested: 0 }).get(id)!;
    for (const r of desk.rows) if (r.company_id !== null && r.is_open) get(r.company_id).open_roles++;
    for (const r of desk.tracked) {
      if (r.company_id === null) continue;
      if (["applied", "interview", "offer", "rejected"].includes(r.stage)) get(r.company_id).applied++;
      else if (r.stage === "interested") get(r.company_id).interested++;
    }
    return desk.catalog.companies.map((c) => ({
      ...c,
      ...(stats.get(c.id) ?? { open_roles: 0, applied: 0, interested: 0 }),
      hidden: String(c.id) in desk.local.hidden.companies,
    }));
  }, [desk]);

  const matched = useMemo(() => {
    if (!all) return [];
    const q = qs.toLowerCase();
    return all
      .filter((c) => (!q || c.name.toLowerCase().includes(q)) && (!src || c.sources.includes(src)) && (!open || c.open_roles > 0))
      .sort((a, b) => Number(b.applied + b.interested > 0) - Number(a.applied + a.interested > 0) || b.open_roles - a.open_roles || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }, [all, qs, src, open]);

  if (!all) return error ? <LoadError error={error} retry={retry} /> : <Skeleton rows={10} />;
  const total = matched.length;
  const rows = matched.slice((page - 1) * COMPANY_PAGE, page * COMPANY_PAGE);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    router.replace(
      hrefWith(pathname, {}, { q: String(form.get("q") ?? "").trim(), src: String(form.get("src") ?? ""), open: String(form.get("open") ?? "") }),
      { scroll: false },
    );
  };

  return (
    <>
      <form key={`${qs}|${src}|${open}`} onSubmit={submit} className="flex flex-wrap items-center gap-2.5 border-b border-line px-5 py-4 md:px-6">
        <input
          name="q"
          aria-label="Search company"
          defaultValue={qs}
          placeholder="Search company"
          className="h-10 min-w-[220px] flex-1 rounded-lg border border-line px-3 text-[13px] outline-none hover:border-gray-bd focus:border-accent"
        />
        <select name="src" aria-label="Tracker" defaultValue={src} className="h-10 rounded-lg border border-line bg-panel px-3 text-[13px]">
          <option value="">All trackers</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_META[s].label}
            </option>
          ))}
        </select>
        <select name="open" aria-label="Open roles" defaultValue={open ? "" : "0"} className="h-10 rounded-lg border border-line bg-panel px-3 text-[13px]">
          <option value="">With open roles</option>
          <option value="0">All companies</option>
        </select>
        <button className="h-10 rounded-lg bg-ink px-4 text-sm font-medium text-white hover:bg-black">Filter</button>
        <span className="ml-auto text-sm text-muted">{total.toLocaleString("en-GB")} companies</span>
      </form>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[13px]">
                <th className="px-5 py-3 font-medium md:px-6">Company</th>
                <th className="px-3 py-3 font-medium">Tier</th>
                <th className="px-3 py-3 text-right font-medium">Open roles</th>
                <th className="px-3 py-3 text-right font-medium">All roles</th>
                <th className="px-3 py-3 text-right font-medium">You applied</th>
                <th className="px-3 py-3 font-medium">HR email</th>
                <th className="px-3 py-3 font-medium">Trackers</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-line hover:bg-[#fafafb]">
                  <td className="px-5 py-2.5 md:px-6">
                    <Link href={`/companies/${c.id}`} className="flex items-center gap-2.5 font-medium hover:underline">
                      <CompanyAvatar name={c.name} />
                      {c.name}
                      {c.hidden && <EyeOff className="size-3.5 text-muted" aria-label="hidden" />}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 text-[13px] text-muted">{c.tier ?? "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.open_roles || <span className="text-muted">0</span>}</td>
                  <td className="px-3 py-2.5 text-right text-muted tabular-nums">{c.total_roles}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {c.applied ? <span className="font-semibold">{c.applied}</span> : c.interested ? <span className="text-muted">{c.interested} interested</span> : <span className="text-muted">—</span>}
                  </td>
                  <td className="px-3 py-2.5 text-[13px]">
                    {c.hr_email ? (
                      <a href={`mailto:${c.hr_email}`} className="flex items-center gap-1.5 hover:underline">
                        <Mail className="size-3.5 text-muted" /> {c.hr_email}
                      </a>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex gap-1">
                      {c.sources.map((s) => (
                        <span key={s} title={isSource(s) ? SOURCE_META[s].label : s}>
                          <SourceDot source={s} className="size-2.5" />
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No companies match.</Empty>
      )}
      <Pagination page={page} total={Math.max(1, Math.ceil(total / COMPANY_PAGE))} hrefFor={(p) => hrefWith("/companies", sp, { page: p > 1 ? String(p) : null })} />
    </>
  );
}
