import { Suspense } from "react";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { hiddenItems } from "@/lib/queries";
import { CATEGORIES } from "@/lib/meta";
import { hideCategoryForm } from "@/app/actions";
import { Empty, PageHeader, Skeleton, fmtDate } from "@/components/ui";
import { UnhideButton } from "./unhide-button";

export const metadata = { title: "Hidden · Intern Desk" };

async function Content() {
  await requireSession();
  const items = await hiddenItems();
  const companies = items.filter((i) => i.kind === "company");
  const categories = items.filter((i) => i.kind === "category");
  const free = CATEGORIES.filter((c) => !categories.some((h) => h.value === c));
  return (
    <div className="grid gap-6 px-5 py-6 md:px-6 lg:grid-cols-2">
      <section className="overflow-hidden rounded-2xl border border-line">
        <h2 className="border-b border-line px-5 py-3 text-sm font-semibold">Hidden categories ({categories.length})</h2>
        {free.length > 0 && (
          <form action={hideCategoryForm} className="flex gap-2 border-b border-line px-5 py-3">
            <select name="category" aria-label="Category to hide" className="h-9 flex-1 rounded-lg border border-line bg-panel px-2 text-sm">
              {free.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button className="h-9 rounded-lg bg-ink px-3 text-sm font-medium text-white hover:bg-black">Hide</button>
          </form>
        )}
        {categories.length ? (
          <ul>
            {categories.map((h) => (
              <li key={h.value} className="flex items-center justify-between border-b border-line px-5 py-2.5 text-sm last:border-b-0">
                {h.value}
                <UnhideButton kind="category" value={h.value} />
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
            {companies.map((h) => (
              <li key={h.value} className="flex items-center justify-between gap-3 border-b border-line px-5 py-2.5 text-sm last:border-b-0">
                {h.company_id ? (
                  <Link href={`/companies/${h.company_id}`} className="hover:underline">
                    {h.label ?? h.value}
                  </Link>
                ) : (
                  (h.label ?? h.value)
                )}
                <span className="ml-auto text-xs text-muted">{fmtDate(h.created_at)}</span>
                <UnhideButton kind="company" value={h.value} />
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
    </div>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Hidden" sub="Companies and categories you don't want to see." />
      <Suspense fallback={<Skeleton rows={6} />}>
        <Content />
      </Suspense>
    </>
  );
}
