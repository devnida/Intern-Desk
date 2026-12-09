import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";
import { listJobs } from "@/lib/queries";
import { parseFilters } from "@/lib/filters";
import { SOURCE_META, STAGE_META, isSource } from "@/lib/meta";
import { STATUS_LABEL } from "@/components/ui";

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : String(v);
  // values come from third-party trackers: never let a spreadsheet run them as formulas
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV of the roles matching the current /jobs filters (all pages). */
export async function GET(request: Request) {
  const store = await cookies();
  if (!(await isValidSession(store.get(SESSION_COOKIE)?.value))) return new Response("Unauthorized", { status: 401 });
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const f = parseFilters(sp);
  const { rows } = await listJobs(f, { limit: 20000, offset: 0 });
  const header = ["Company", "Role", "Category", "Subcategory", "Type", "Countries", "Locations", "Start", "Opens", "Closes", "Status", "Stage", "Applied on", "Trackers", "Link"];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.company,
        r.title,
        r.category,
        r.subcategory,
        r.job_type,
        r.countries,
        r.locations,
        r.start_period,
        r.opens_at,
        r.closes_at,
        STATUS_LABEL[r.status] ?? r.status,
        STAGE_META[r.stage]?.label ?? r.stage,
        r.applied_at?.slice(0, 10),
        (r.sources ?? "").split(",").map((s) => (isSource(s) ? SOURCE_META[s].short : s)),
        r.apply_url,
      ]
        .map(esc)
        .join(","),
    );
  }
  const date = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="intern-desk-roles-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
