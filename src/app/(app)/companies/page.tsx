import { Suspense } from "react";
import Link from "next/link";
import { Mail, EyeOff } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { COMPANY_PAGE, listCompanies } from "@/lib/queries";
import { hrefWith, type SP } from "@/lib/filters";
import { SOURCES, SOURCE_META, isSource } from "@/lib/meta";
import { CompanyAvatar, Empty, PageHeader, Skeleton, SourceDot } from "@/components/ui";
import { Pagination } from "@/components/pagination";

export const metadata = { title: "Companies · Intern Desk" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  await requireSession();
  const sp = await searchParams;
  const qs = one(sp.q).slice(0, 100);
  const open = one(sp.open) !== "0";
  const src = isSource(one(sp.src)) ? one(sp.src) : "";
  const page = Math.max(1, Math.min(1000, Math.floor(Number(one(sp.page)) || 1)));
  const { rows, total } = await listCompanies({ q: qs, open, src, page });
  return (
    <>
      <form className="flex flex-wrap items-center gap-2.5 border-b border-line px-5 py-4 md:px-6">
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

export default function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  return (
    <>
      <PageHeader title="Companies" sub="Every employer across the trackers, with your history there." />
      <Suspense fallback={<Skeleton rows={10} />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
