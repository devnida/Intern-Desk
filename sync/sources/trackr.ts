import { SOURCE_META, type JobType, type Requirement, type SourceId } from "../../src/lib/meta";
import { getJson, sleep } from "../http";
import { isoDate, jobTypeFromTitle, parseStartLabel, trackrCategory } from "../taxonomy";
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
/** current recruiting season on Trackr (roles starting 2026-2027 are listed under 2027) */
const SEASON = process.env.TRACKR_SEASON || "2027";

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
  const { category, sub } = trackrCategory(p.divisions ?? [], p.name);
  const cats = p.categories ?? [];
  const startCat = cats.find((c) => /start/i.test(c));
  const start = parseStartLabel(startCat);
  const ws = cats.some((c) => /working student/i.test(c));
  const type = ws ? "Working student" : (TYPE_MAP[p.type] ?? jobTypeFromTitle(p.name));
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
    countries: [country],
    category,
    subcategory: sub,
    jobType: type,
    startPeriod: start.label,
    startMonth: start.month,
    opensAt: isoDate(p.openingDate),
    closesAt: isoDate(p.closingDate),
    rolling: p.rolling,
    applyUrl: cleanUrl(p.url),
    sourceUrl: `${SOURCE_META[source].url}/${p.type}`,
    requirements: hasReq ? requirements : null,
    note: p.notes?.trim() || null,
    sourceClosed: cats.includes("Expired Jobs"),
    season: Number(SEASON) || null,
    company_info: { name: company, careersUrl: cleanUrl(p.company?.careersSite ?? null) } satisfies CompanyInfo,
  };
}

function trackrSource(id: SourceId, region: string, country: string): Source {
  return {
    id,
    async fetch(): Promise<FetchResult> {
      const listings: Listing[] = [];
      const counts: string[] = [];
      for (const type of TYPES) {
        const q = new URLSearchParams({ region, industry: "Finance", season: SEASON, type });
        const data = await getJson<{ programmes: TrackrProgramme[] }>(`${API}?${q}`);
        if (!Array.isArray(data.programmes)) throw new Error(`Trackr ${type}: unexpected response (no programmes array)`);
        for (const p of data.programmes) listings.push(mapTrackr(id, country, { ...p, type: p.type || type }));
        if (data.programmes.length) counts.push(`${type.replace(/-programmes|-internships/, "")} ${data.programmes.length}`);
        await sleep(400 + Math.random() * 400);
      }
      return { listings, companies: [], complete: listings.length > 0, info: counts.join(", ") };
    },
  };
}

export const trackrUk = trackrSource("trackr_uk", "UK", "United Kingdom");
export const trackrDe = trackrSource("trackr_de", "Germany", "Germany");
