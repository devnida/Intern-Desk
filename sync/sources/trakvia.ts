import { getText, sleep } from "../http";
import { isoDate, parseStartLabel, saneDates, splitLocation, trakviaCategory, trakviaType, uniq } from "../taxonomy";

const INTERN_WORD =
  /intern|stage|stagiaire|praktik|werkstud|alternan|apprenti|pr[aá]cticas|\bbeca|tirocin|placement|trainee|graduate|summer|off[- ]?cycle|working student|\bv\.?i\.?e\b|spring|insight/i;
const PERMANENT =
  /\b(h\/f|f\/h|m\/f|f\/m|chargé|charge d|ingénieur|ingenieur|gestionnaire|chef|responsable|manager|senior|directeur|director)\b/i;

/**
 * Trakvia writes "… Intern" into many translated titles; the original posting title tells whether it
 * really is an internship. Permanent French "H/F" roles without any internship word become Graduate (entry-level).
 */
export function trakviaJobType(programm: string | null, title: string, raw: string) {
  const t = trakviaType(programm, raw);
  if ((t === "Off-cycle" || t === "Summer" || t === "Internship") && !INTERN_WORD.test(raw) && PERMANENT.test(raw)) return "Graduate";
  return t === "Other" ? trakviaType(programm, `${title} ${raw}`) : t;
}
import { readAfter, type SValue } from "./seroval";
import type { FetchResult, Listing, Source } from "./types";

type TJob = {
  id: string;
  title: string;
  title_raw?: string;
  organization: string;
  tier?: string | null;
  branche?: string | null;
  programm?: string | null;
  zeitraum?: string | null;
  beginn?: string | null;
  sprache?: string | null;
  date_posted?: string | null;
  date_validthrough?: string | null;
  long_running?: boolean;
  locations_derived?: string[];
};

const BASE = "https://www.trakvia.de/en/tracker";

export function parseTrakviaPage(html: string): { jobs: TJob[]; pageCount: number | null; total: number | null } {
  const jobs = readAfter(html, "pageJobs");
  if (!Array.isArray(jobs)) throw new Error("Trakvia: pageJobs not found (page layout changed?)");
  const pc = readAfter(html, "pageCount");
  const total = readAfter(html, "listCount");
  return {
    jobs: jobs.filter((j): j is Record<string, SValue> => !!j && typeof j === "object" && !Array.isArray(j)) as unknown as TJob[],
    pageCount: typeof pc === "number" ? pc : null,
    total: typeof total === "number" ? total : null,
  };
}

/**
 * Trakvia only reveals the employer link to signed-in users (/go/<id> needs a signed token),
 * so the apply link is a web search for the original posting title at that company.
 */
export function searchUrl(company: string, rawTitle: string) {
  return `https://www.google.com/search?q=${encodeURIComponent(`${company} "${rawTitle}"`)}`;
}

export function mapTrakvia(j: TJob): Listing {
  const locs = (j.locations_derived ?? []).filter((l) => typeof l === "string");
  const places = locs.map(splitLocation);
  const z = j.zeitraum && j.zeitraum !== "-" ? j.zeitraum : null;
  const start = parseStartLabel(z ?? j.beginn);
  const company = j.organization.trim();
  const raw = (j.title_raw || j.title).trim();
  return {
    source: "trakvia",
    extId: j.id,
    title: j.title.trim(),
    company,
    locations: locs,
    countries: uniq(places.map((p) => p.country)),
    category: trakviaCategory(j.branche ?? null, `${j.title} ${raw}`),
    subcategory: j.branche ?? null,
    jobType: trakviaJobType(j.programm ?? null, j.title, raw),
    startPeriod: start.label,
    startMonth: start.month,
    ...saneDates(isoDate(j.date_posted), isoDate(j.date_validthrough)),
    rolling: j.long_running ? true : null,
    applyUrl: searchUrl(company, raw),
    sourceUrl: `${BASE}?q=${encodeURIComponent(company)}`,
    requirements: null,
    note: raw !== j.title ? `Original title: ${raw}` : null,
    sourceClosed: false,
    titleHint: raw,
    company_info: { name: company, tier: j.tier ?? null },
  };
}

export const trakvia: Source = {
  id: "trakvia",
  async fetch(): Promise<FetchResult> {
    const maxPages = Number(process.env.TRAKVIA_MAX_PAGES) || Infinity;
    const first = parseTrakviaPage(await getText(BASE));
    const pageCount = Math.min(first.pageCount ?? 1, maxPages, 400);
    const byId = new Map<string, TJob>();
    for (const j of first.jobs) byId.set(j.id, j);
    let failed = 0;
    for (let p = 2; p <= pageCount; p++) {
      await sleep(700 + Math.random() * 900);
      try {
        const page = parseTrakviaPage(await getText(`${BASE}?seite=${p}`));
        for (const j of page.jobs) byId.set(j.id, j);
      } catch (e) {
        failed++;
        console.warn(`trakvia page ${p} failed: ${(e as Error).message}`);
        if (failed > 5) throw new Error(`Trakvia: too many failed pages (${failed}), last: ${(e as Error).message}`);
      }
    }
    const listings = [...byId.values()].map(mapTrakvia);
    // closed-role detection only if we really walked the whole list
    const complete =
      maxPages === Infinity && failed === 0 && first.total !== null && listings.length >= first.total * 0.95;
    return {
      listings,
      companies: [],
      complete,
      info: `${pageCount} pages, ${listings.length}/${first.total ?? "?"} roles${failed ? `, ${failed} pages failed` : ""}`,
    };
  },
};

