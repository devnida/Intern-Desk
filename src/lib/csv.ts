import { SOURCE_META, STAGE_META, isSource } from "./meta";
import type { JobRow } from "./catalog";

const STATUS: Record<string, string> = { open: "Open", closed: "Closed", deadline: "Deadline passed", start_passed: "Start passed" };

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : String(v);
  // values come from third-party trackers: never let a spreadsheet run them as formulas
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function rolesCsv(rows: JobRow[]) {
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
        STATUS[r.status] ?? r.status,
        STAGE_META[r.stage]?.label ?? r.stage,
        r.applied_at?.slice(0, 10),
        r.sources.map((s) => (isSource(s) ? SOURCE_META[s].short : s)),
        r.apply_url,
      ]
        .map(esc)
        .join(","),
    );
  }
  return "﻿" + lines.join("\r\n");
}

/** Hands the browser a file to save. */
export function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
