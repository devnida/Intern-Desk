import { SOURCE_META, type Category, type SourceId } from "../../src/lib/meta";
import { getText } from "../http";
import { categoryFromText, cityCountry, formatMonths, isoDate, jobTypeFromTitle, uniq } from "../taxonomy";
import type { CompanyInfo, FetchResult, Listing, Source } from "./types";

type EPosition = {
  id: string;
  title: string;
  openingDate: string | null;
  deadline: string | null;
  careersUrl: string | null;
  notes: string | null;
  closed: boolean;
  openMonths: string[];
  locations: string[];
  categories: string[];
};
type ECompany = {
  id: string;
  name: string;
  tier: string | null;
  locations: string[];
  categories: string[];
  websiteUrl: string | null;
  careersUrl: string | null;
  hrEmail: string | null;
  closed: boolean;
  positions: EPosition[];
};

/** Next.js App Router pages stream their data as RSC chunks in self.__next_f.push([1,"..."]). */
export function extractRsc(html: string): string {
  const out: string[] = [];
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  for (const m of html.matchAll(re)) out.push(JSON.parse(m[1]) as string);
  return out.join("");
}

export function extractCompanies(html: string): ECompany[] {
  const rsc = extractRsc(html);
  const key = '"companies":[';
  const i = rsc.indexOf(key);
  if (i < 0) throw new Error("Emergers: companies array not found (page layout changed?)");
  // walk the array with a bracket counter that respects strings
  const start = i + key.length - 1;
  let depth = 0;
  let inStr = false;
  for (let j = start; j < rsc.length; j++) {
    const c = rsc[j];
    if (inStr) {
      if (c === "\\") j++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") {
      depth--;
      if (depth === 0) return JSON.parse(rsc.slice(start, j + 1)) as ECompany[];
    }
  }
  throw new Error("Emergers: unterminated companies array");
}

function category(source: SourceId, title: string, cats: string[]): { category: Category; sub: string | null } {
  if (source === "emergers_ib") return { category: "Investment Banking", sub: cats.join(", ") || null };
  if (cats.includes("VC") || /venture/i.test(title)) return { category: "Venture Capital", sub: null };
  const fromTitle = categoryFromText(title);
  if (fromTitle === "Private Credit" || fromTitle === "Real Assets") return { category: fromTitle, sub: null };
  return { category: "Private Equity", sub: cats.join(", ") || null };
}

export function mapEmergers(source: SourceId, companies: ECompany[]): { listings: Listing[]; companies: CompanyInfo[] } {
  const listings: Listing[] = [];
  const infos: CompanyInfo[] = [];
  for (const c of companies) {
    const info: CompanyInfo = {
      name: c.name.trim(),
      tier: c.tier,
      website: c.websiteUrl,
      careersUrl: c.careersUrl,
      hrEmail: c.hrEmail,
    };
    infos.push(info);
    for (const p of c.positions ?? []) {
      const locs = p.locations?.length ? p.locations : c.locations ?? [];
      const start = formatMonths(p.openMonths ?? []);
      const { category: cat, sub } = category(source, p.title, p.categories ?? []);
      listings.push({
        source,
        extId: p.id,
        title: p.title.trim(),
        company: info.name,
        locations: locs,
        countries: uniq(locs.map((l) => cityCountry(l))),
        category: cat,
        subcategory: sub,
        jobType: ((t) => (t === "Internship" ? "Off-cycle" : t))(jobTypeFromTitle(p.title, "Off-cycle")),
        startPeriod: start.label,
        startMonth: start.month,
        opensAt: isoDate(p.openingDate),
        closesAt: isoDate(p.deadline),
        rolling: null,
        applyUrl: p.careersUrl || c.careersUrl,
        sourceUrl: SOURCE_META[source].url,
        requirements: null,
        note: p.notes?.trim() || null,
        sourceClosed: Boolean(p.closed),
        company_info: info,
      });
    }
  }
  return { listings, companies: infos };
}

function emergersSource(id: SourceId): Source {
  return {
    id,
    async fetch(): Promise<FetchResult> {
      const html = await getText(SOURCE_META[id].url);
      const companies = extractCompanies(html);
      const out = mapEmergers(id, companies);
      return { ...out, complete: companies.length > 20 };
    },
  };
}

export const emergersIb = emergersSource("emergers_ib");
export const emergersPe = emergersSource("emergers_pe");
