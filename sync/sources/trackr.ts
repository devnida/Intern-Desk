import { SOURCE_META, type JobType, type Requirement, type SourceId } from "../../src/lib/meta";
import { getJson, sleep } from "../http";
import { isoDate, jobTypeFromTitle, parseStartLabel, saneDates, splitLocation, trackrCategory, uniq } from "../taxonomy";
import { HttpError } from "../http";
import type { CompanyInfo, FetchResult, Listing, Source } from "./types";

type TrackrProgramme = {
  id: string;
  name: string;
  url: string | null;
  region: string;
  type: string;
  divisions: string[];
  categories: string[];
  locations: string[];
  openingDate: string | null;
  closingDate: string | null;
  rolling: boolean | null;
  cv: boolean | null;
  coverLetter: string | null;
  writtenAnswers: string | null;
  notes: string | null;
  company: { id: string; name: string; careersSite?: string | null } | null;
  season?: string;
  companyId: string;
};

const API = "https://api.the-trackr.com/programmes";

/** Trackr programme types (URL slugs) and how they map to our job types. */
const TYPE_MAP: Record<string, JobType> = {
  "summer-internships": "Summer",
  "spring-weeks": "Spring week",
  "insight-programmes": "Spring week",
  "off-cycle-internships": "Off-cycle",
  "graduate-programmes": "Graduate",
  "industrial-placements": "Placement",
};
const TYPES = Object.keys(TYPE_MAP);
/**
 * Recruiting seasons to read. Trackr files roles under the year they lead to (in Dec 2026 the live
 * season is 2027); from July the next season starts filling up, so the current and the next one are read.
 * TRACKR_SEASON overrides (comma separated).
 */
export function trackrSeasons(now = new Date()): string[] {
  if (process.env.TRACKR_SEASON) return process.env.TRACKR_SEASON.split(",").map((x) => x.trim());
  const y = now.getUTCFullYear() + (now.getUTCMonth() >= 6 ? 1 : 0);
  return [String(y), String(y + 1)];
}

/** Programme types each region has had so far: an empty answer for one of these means the read is not complete. */
const EXPECTED: Record<string, string[]> = {
  UK: ["summer-internships", "spring-weeks", "off-cycle-internships", "graduate-programmes", "industrial-placements"],
  Germany: ["summer-internships", "off-cycle-internships", "graduate-programmes"],
};

function req(v: unknown): Requirement | undefined {
  if (v === true) return "required";
  if (v === false) return "no";
  if (typeof v !== "string" || !v) return undefined;
  if (/^(yes|required|true)$/i.test(v)) return "required";
  if (/optional/i.test(v)) return "optional";
  if (/^(no|false)$/i.test(v)) return "no";
  return undefined;
}

function cleanUrl(u: string | null) {
  if (!u) return null;
  try {
    const url = new URL(u);
    for (const k of [...url.searchParams.keys()]) if (k.startsWith("utm_")) url.searchParams.delete(k);
    return url.toString();
  } catch {
    return u;
  }
}

export function mapTrackr(source: SourceId, country: string, p: TrackrProgramme): Listing {
  const company = (p.company?.name ?? p.companyId).trim();
  const { category, sub } = trackrCategory(p.divisions ?? [], p.name, p.categories ?? []);
  const cats = p.categories ?? [];
  const startCat = cats.find((c) => /start/i.test(c));
  const start = parseStartLabel(startCat);
  const ws = cats.some((c) => /working student/i.test(c));
  // the title wins when it is explicit (Trackr's spring-weeks list also holds summer internships)
  const fromTitle = jobTypeFromTitle(p.name, "Other");
  const explicit = /summer|spring|insight|off[- ]?cycle|placement|werkstudent|working student/i.test(p.name);
  const type = ws ? "Working student" : explicit && fromTitle !== "Other" ? fromTitle : (TYPE_MAP[p.type] ?? fromTitle);
  const requirements = {
    cv: req(p.cv),
    cover_letter: req(p.coverLetter),
    written_answers: req(p.writtenAnswers),
  };
  const hasReq = Object.values(requirements).some(Boolean);
  return {
    source,
    extId: p.id,
    title: p.name.trim(),
    company,
    locations: p.locations?.length ? p.locations : [],
    countries: p.locations?.length ? uniq(p.locations.map((l) => splitLocation(l).country ?? country)) : [country],
    category,
    subcategory: sub,
    jobType: type,
    startPeriod: start.label,
    startMonth: start.month,
    ...saneDates(isoDate(p.openingDate), isoDate(p.closingDate)),
    rolling: p.rolling,
    applyUrl: cleanUrl(p.url),
    sourceUrl: `${SOURCE_META[source].url}/${p.type}`,
    requirements: hasReq ? requirements : null,
    note: p.notes?.trim() || null,
    sourceClosed: cats.includes("Expired Jobs"),
    season: Number(p.season) || null,
    company_info: { name: company, careersUrl: cleanUrl(p.company?.careersSite ?? null) } satisfies CompanyInfo,
  };
}

function trackrSource(id: SourceId, region: string, country: string): Source {
  return {
    id,
    async fetch(): Promise<FetchResult> {
      const listings: Listing[] = [];
      const counts: string[] = [];
      const perType: Record<string, number> = {};
      for (const season of trackrSeasons()) {
        for (const type of TYPES) {
          const q = new URLSearchParams({ region, industry: "Finance", season, type });
          let data: { programmes: TrackrProgramme[] };
          try {
            const raw = await getJson<{ programmes: TrackrProgramme[] } | unknown[]>(`${API}?${q}`);
            // when the daily quota (100 requests per IP) is used up the API answers a bare []
            if (Array.isArray(raw)) throw new Error("Trackr API daily limit reached (100 requests/day per IP); it resets within 24h");
            data = raw;
          } catch (e) {
            // a season Trackr doesn't know yet answers 422
            if (e instanceof HttpError && e.status === 422) continue;
            throw e;
          }
          if (!Array.isArray(data.programmes)) throw new Error(`Trackr ${type}: unexpected response (no programmes array)`);
          for (const p of data.programmes) listings.push(mapTrackr(id, country, { ...p, type: p.type || type, season }));
          perType[type] = (perType[type] ?? 0) + data.programmes.length;
          if (data.programmes.length) counts.push(`${season} ${type.replace(/-programmes|-internships/, "")} ${data.programmes.length}`);
          await sleep(400 + Math.random() * 400);
        }
      }
      const missing = (EXPECTED[region] ?? []).filter((t) => !perType[t]);
      return {
        listings,
        companies: [],
        complete: listings.length > 0 && missing.length === 0,
        info: counts.join(", ") + (missing.length ? ` (no ${missing.join(", ")}: closed detection skipped)` : ""),
      };
    },
  };
}

export const trackrUk = trackrSource("trackr_uk", "UK", "United Kingdom");
export const trackrDe = trackrSource("trackr_de", "Germany", "Germany");
