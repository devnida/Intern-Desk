import type { Category, JobType } from "../src/lib/meta";

// ------------------------------------------------------------------ text

export function stripAccents(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

const LEGAL = /\b(ag|gmbh|se|plc|llp|lp|llc|inc|ltd|limited|sa|s a|sas|nv|bv|kg|co kg|co|company|mbh|holding|holdings|group|international|the)\b/g;

/** Known names for the same employer across trackers (after normalisation). */
const ALIASES: Record<string, string> = {
  jpmorganchase: "jp morgan",
  "jpmorgan chase": "jp morgan",
  jpmorgan: "jp morgan",
  "jp morgan chase": "jp morgan",
  "robert w baird": "baird",
  consuspartner: "consus partner",
  clubfunding: "clubfunding",
  "triton partners": "triton",
  "astorg partners": "astorg",
  "drake star partners": "drake star",
  "interpath advisory": "interpath",
  "rsm uk": "rsm",
};

/** "Rödl & Partner GmbH" -> "rodl partner"; "Rothschild & Co." -> "rothschild"; "The Carlyle Group" -> "carlyle" */
export function companyKey(name: string) {
  const k = stripAccents(name.toLowerCase().replace(/ß/g, "ss"))
    .replace(/[^a-z0-9]+/g, " ")
    .replace(LEGAL, " ")
    .replace(/\s+/g, " ")
    .trim();
  const flat = k.replace(/\s/g, "");
  return ALIASES[k] ?? ALIASES[flat] ?? k;
}

export function titleKey(title: string) {
  return stripAccents(title.toLowerCase())
    .replace(/\((m|w|d|f|h|x|all genders?)[/|,\s]*(m|w|d|f|h|x)?[/|,\s]*(m|w|d|f|h|x)?\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// ------------------------------------------------------------- countries

const CITY_COUNTRY: Record<string, string> = {
  zurich: "Switzerland",
  zürich: "Switzerland",
  zug: "Switzerland",
  baar: "Switzerland",
  pfäffikon: "Switzerland",
  pfaffikon: "Switzerland",
  freienbach: "Switzerland",
  crissier: "Switzerland",
  genf: "Switzerland",
  geneva: "Switzerland",
  basel: "Switzerland",
  bern: "Switzerland",
  lausanne: "Switzerland",
  lugano: "Switzerland",
  vienna: "Austria",
  wien: "Austria",
  salzburg: "Austria",
  linz: "Austria",
  graz: "Austria",
  innsbruck: "Austria",
  antwerp: "Belgium",
  brussels: "Belgium",
  luxembourg: "Luxembourg",
  amsterdam: "Netherlands",
  london: "United Kingdom",
  paris: "France",
  montreuil: "France",
  "cesson-sévigné": "France",
  milan: "Italy",
  madrid: "Spain",
  europa: "Europe",
  // Paris region and other French cities Trakvia lists without a country
  massy: "France",
  "issy-les-moulineaux": "France",
  blagnac: "France",
  "charenton-le-pont": "France",
  "boulogne-billancourt": "France",
  puteaux: "France",
  nanterre: "France",
  "neuilly-sur-seine": "France",
  "levallois-perret": "France",
  rennes: "France",
  poitiers: "France",
  perpignan: "France",
  mérignac: "France",
  "la défense": "France",
  "saint-ouen": "France",
  "saint-denis": "France",
  "rueil-malmaison": "France",
  "roissy-en-france": "France",
  orléans: "France",
  montrouge: "France",
  courbevoie: "France",
  lyon: "France",
  toulouse: "France",
  bordeaux: "France",
  lille: "France",
  nantes: "France",
  marseille: "France",
  diegem: "Belgium",
  cardiff: "United Kingdom",
  belfast: "United Kingdom",
  southampton: "United Kingdom",
  edinburgh: "United Kingdom",
  manchester: "United Kingdom",
  dublin: "Ireland",
  brighton: "United Kingdom",
  cologne: "Germany",
  glattbrugg: "Switzerland",
  lorient: "France",
  "montigny-le-bretonneux": "France",
};

const COUNTRY_ALIASES: Record<string, string> = {
  uk: "United Kingdom",
  "united kingdom": "United Kingdom",
  "great britain": "United Kingdom",
  england: "United Kingdom",
  germany: "Germany",
  deutschland: "Germany",
  switzerland: "Switzerland",
  schweiz: "Switzerland",
  czechia: "Czech Republic",
  "czech republic": "Czech Republic",
  eu: "Europe",
  "hong kong": "Hong Kong",
  us: "United States",
  usa: "United States",
  "united states": "United States",
};

const KNOWN_COUNTRIES = new Set(
  [
    "Austria",
    "Belgium",
    "Bulgaria",
    "Croatia",
    "Cyprus",
    "Czech Republic",
    "Denmark",
    "Estonia",
    "Finland",
    "France",
    "Germany",
    "Greece",
    "Hungary",
    "Ireland",
    "Italy",
    "Latvia",
    "Lithuania",
    "Luxembourg",
    "Malta",
    "Monaco",
    "Netherlands",
    "Norway",
    "Poland",
    "Portugal",
    "Romania",
    "Slovakia",
    "Slovenia",
    "Spain",
    "Sweden",
    "Switzerland",
    "United Kingdom",
    "United States",
    "Hong Kong",
    "Singapore",
    "United Arab Emirates",
    "Liechtenstein",
    "Serbia",
    "Ukraine",
    "Turkey",
  ].map((c) => c.toLowerCase()),
);

export function normalizeCountry(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const low = s.toLowerCase();
  if (COUNTRY_ALIASES[low]) return COUNTRY_ALIASES[low];
  if (KNOWN_COUNTRIES.has(low)) return s.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bAnd\b/g, "and");
  return null;
}

/** Country for a bare city name (Emergers). Emergers is a DACH tracker, so unknown cities default to Germany. */
export function cityCountry(city: string, fallback: string | null = "Germany"): string | null {
  const low = city.trim().toLowerCase();
  const firstWord = low.split(/[\s\d]+/)[0]; // "belfast bt1" -> "belfast"
  return CITY_COUNTRY[low] ?? normalizeCountry(city) ?? CITY_COUNTRY[firstWord] ?? fallback;
}

/** "Paris, France" -> {city: "Paris", country: "France"}; "Germany" -> {country: "Germany"} */
export function splitLocation(loc: string): { city: string | null; country: string | null } {
  const parts = loc
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return { city: null, country: null };
  const last = parts[parts.length - 1];
  const country = normalizeCountry(last);
  if (country) return { city: parts.length > 1 ? parts.slice(0, -1).join(", ") : null, country };
  return { city: parts.join(", "), country: cityCountry(parts[0], null) };
}

export function uniq<T>(xs: (T | null | undefined)[]): T[] {
  return [...new Set(xs.filter((x): x is T => x !== null && x !== undefined && x !== ""))];
}

// ------------------------------------------------------------- categories

const KEYWORDS: [RegExp, Category][] = [
  [/venture|\bvc\b/i, "Venture Capital"],
  [/private equity|private markets|buyout|\bpe\b/i, "Private Equity"],
  [/private (credit|debt)|direct lending|leveraged loan/i, "Private Credit"],
  [/real estate|immobilien|(?<!\bit )(?<!technology )infrastructure(?! (engineer|systems|developer|analyst - it))/i, "Real Assets"],
  [/investment bank|\bm&a\b|mergers|\becm\b|\bdcm\b|(debt|equity) capital markets|lev ?fin|leveraged finance|restructuring|corporate finance advisory|coverage|fig\b/i, "Investment Banking"],
  [/sales (&|and) trading|\btrading\b|\btraders?\b|markets|structuring|\bsales\b.*(desk|equit|fixed)/i, "Sales & Trading"],
  [/quant|hedge fund|systematic/i, "Hedge Funds & Quant"],
  [/equity research|\bresearch\b/i, "Research"],
  [/asset management|portfolio management|fund management|investment strategy/i, "Asset Management"],
  [/wealth|private bank/i, "Wealth Management"],
  [/corporate banking|transaction banking|commercial banking/i, "Corporate & Private Banking"],
  [/insurance|underwriting|actuar|reinsurance/i, "Insurance"],
  [/consult|strategy (analyst|consult)|beratung/i, "Consulting"],
  [/audit|tax|steuer|accounting|wirtschaftspr/i, "Audit, Tax & Accounting"],
  [/risk|compliance|\baml\b|\bkyc\b/i, "Risk & Compliance"],
  [/controlling|treasury|fp&a|financial planning|in-?house m&a|corporate development|finance\b/i, "Corporate Finance"],
  [/software|developer|engineer|data scien|\bit\b|technology|cyber/i, "Technology"],
  [/operations|\bhr\b|human resources|recruit|marketing|procurement|legal/i, "Operations & Corporate Functions"],
];

export function categoryFromText(text: string): Category | null {
  for (const [re, cat] of KEYWORDS) if (re.test(text)) return cat;
  return null;
}

/** Trackr divisions look like "Finance|Private Markets|Private Equity". */
const TRACKR_CATS: [RegExp, Category][] = [
  [/trading and quant/i, "Hedge Funds & Quant"],
  [/pensions and insurance/i, "Insurance"],
  [/accounting and audit|big 4/i, "Audit, Tax & Accounting"],
  [/real estate/i, "Real Assets"],
  [/asset management/i, "Asset Management"],
  [/consulting/i, "Consulting"],
  [/bulge bracket|elite boutique|middle market/i, "Investment Banking"],
  [/buy-side/i, "Private Equity"],
];

export function trackrCategory(divisions: string[], title: string, cats: string[] = []): { category: Category; sub: string | null } {
  for (const d of divisions) {
    const [, l2 = "", l3 = ""] = d.split("|");
    const sub = l3 || null;
    switch (l2) {
      case "Investment Banking":
        return { category: "Investment Banking", sub };
      case "Private Markets":
      case "Private Investing": {
        if (/venture/i.test(l3)) return { category: "Venture Capital", sub };
        if (/credit|debt/i.test(l3)) return { category: "Private Credit", sub };
        if (/real estate|infrastructure/i.test(l3)) return { category: "Real Assets", sub };
        return { category: "Private Equity", sub };
      }
      case "Proprietary Trading":
      case "Hedge Funds":
        return { category: "Hedge Funds & Quant", sub };
      case "Sales & Trading":
        return { category: "Sales & Trading", sub };
      case "Asset Management":
        return { category: "Asset Management", sub };
      case "Equity Research":
        return { category: "Research", sub };
      case "Corporate & Private Banking":
        return { category: /private/i.test(l3) ? "Wealth Management" : "Corporate & Private Banking", sub };
      case "Consulting":
        return { category: "Consulting", sub };
      case "Audit, Accounting & Tax":
        return { category: "Audit, Tax & Accounting", sub };
      case "Pensions & Insurance":
        return { category: "Insurance", sub };
      case "Middle & Back Office":
        return { category: /risk|compliance/i.test(l3) ? "Risk & Compliance" : "Operations & Corporate Functions", sub };
      case "Miscellaneous":
        if (/in-house finance/i.test(l3)) return { category: "Corporate Finance", sub };
        break;
    }
  }
  const fromText = categoryFromText(title);
  if (fromText) return { category: fromText, sub: null };
  for (const [re, cat] of TRACKR_CATS) if (cats.some((c) => re.test(c))) return { category: cat, sub: null };
  return { category: "Other", sub: null };
}

const TRAKVIA_BRANCHE: Record<string, Category> = {
  Consulting: "Consulting",
  "Audit & Accounting": "Audit, Tax & Accounting",
  Technology: "Technology",
  "Ops & Corporate Functions": "Operations & Corporate Functions",
  "HR & Recruiting": "Operations & Corporate Functions",
  "Investment Banking": "Investment Banking",
  "Risk & Compliance": "Risk & Compliance",
  Corporate: "Corporate Finance",
  Finance: "Corporate Finance",
  "Corporate Strategy & M&A": "Corporate Finance",
  "Hedge Fund & Quant Trading": "Hedge Funds & Quant",
  "Asset Management": "Asset Management",
  "Private Banking & Wealth Management": "Wealth Management",
  "Real Estate": "Real Assets",
  Infrastructure: "Real Assets",
  Research: "Research",
  "Private Equity": "Private Equity",
  "Venture Capital": "Venture Capital",
  "Private Credit": "Private Credit",
  "Sales & Trading": "Sales & Trading",
  Insurance: "Insurance",
  "Corporate Banking": "Corporate & Private Banking",
};

export function trakviaCategory(branche: string | null, title: string): Category {
  if (branche && TRAKVIA_BRANCHE[branche]) return TRAKVIA_BRANCHE[branche];
  return categoryFromText(`${branche ?? ""} ${title}`) ?? "Other";
}

// ----------------------------------------------------------------- types

export function jobTypeFromTitle(title: string, fallback: JobType = "Internship"): JobType {
  const t = title.toLowerCase();
  if (/werkstudent|working student|student assistant|studentische/.test(t)) return "Working student";
  if (/spring (week|insight)|insight (week|day|programme|program)/.test(t)) return "Spring week";
  if (/summer/.test(t)) return "Summer";
  if (/off[- ]?cycle|seasonal|\bq[1-4]\b|\bh[12]\b|praktik|placement/.test(t)) return "Off-cycle";
  if (/\bintern(ship)?s?\b|praktikum|stagiaire|\bstage\b|pr[aá]cticas|tirocinio/.test(t)) return "Internship";
  if (/graduate|analyst|associate|trainee|einstieg|junior/.test(t)) return "Graduate";
  return fallback;
}

const TRAKVIA_PROGRAMM: Record<string, JobType> = {
  off_cycle: "Off-cycle",
  summer: "Summer",
  spring_week: "Spring week",
  springweek: "Spring week",
  graduate: "Graduate",
  einstieg: "Graduate",
  werkstudent: "Working student",
  working_student: "Working student",
};

export function trakviaType(programm: string | null, title: string): JobType {
  if (programm && TRAKVIA_PROGRAMM[programm]) return TRAKVIA_PROGRAMM[programm];
  return jobTypeFromTitle(title, "Other");
}

// --------------------------------------------------------- start period

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type StartPeriod = { label: string | null; month: string | null };

/** "2027 Q1 Start" / "Q1 2027" / "Immediate" / "Summer 2027" / "2027" */
export function parseStartLabel(raw: string | null | undefined, now = new Date()): StartPeriod {
  if (!raw) return { label: null, month: null };
  const s = raw.trim();
  if (!s || s === "-" || /unspecified/i.test(s)) return { label: null, month: null };
  if (/immediate|asap|sofort/i.test(s)) return { label: "Immediate", month: now.toISOString().slice(0, 7) };
  let m = s.match(/(\d{4})\s*Q([1-4])|Q([1-4])\s*(\d{4})/i);
  if (m) {
    const year = m[1] ?? m[4];
    const q = Number(m[2] ?? m[3]);
    return { label: `Q${q} ${year}`, month: `${year}-${String((q - 1) * 3 + 1).padStart(2, "0")}` };
  }
  m = s.match(/H([12])\s*(\d{4})|(\d{4})\s*H([12])/i);
  if (m) {
    const h = Number(m[1] ?? m[4]);
    const year = m[2] ?? m[3];
    return { label: `H${h} ${year}`, month: `${year}-${h === 1 ? "01" : "07"}` };
  }
  m = s.match(/summer\s*(\d{4})/i);
  if (m) return { label: `Summer ${m[1]}`, month: `${m[1]}-06` };
  m = s.match(/(spring|autumn|fall|winter)\s*(\d{4})/i);
  if (m) {
    const season = m[1].toLowerCase() === "fall" ? "autumn" : m[1].toLowerCase();
    const mo = { spring: "03", autumn: "09", winter: "12" }[season as "spring" | "autumn" | "winter"];
    return { label: `${season[0].toUpperCase()}${season.slice(1)} ${m[2]}`, month: `${m[2]}-${mo}` };
  }
  if (/^(flexible|flexibel|asap|-|tbd|n\/a)$/i.test(s)) return { label: null, month: null };
  m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{4})$/);
  if (m) {
    const hit = MONTH_WORDS.find(([re]) => re.test(m![1]));
    if (hit) return { label: `${MONTHS[hit[1] - 1]} ${m[2]}`, month: `${m[2]}-${String(hit[1]).padStart(2, "0")}` };
  }
  m = s.match(/^(\d{4})-(\d{2})$/);
  if (m) return { label: `${MONTHS[Number(m[2]) - 1]} ${m[1]}`, month: s };
  m = s.match(/^(\d{4})$/);
  if (m) return { label: m[1], month: `${m[1]}-01` };
  return { label: s.slice(0, 40), month: null };
}

/** ["2027-01","2027-02","2027-03"] -> "Q1 2027"; ranges otherwise ("Jan–Jun 2027", "Nov 2026 – Feb 2027"). */
export function formatMonths(months: string[]): StartPeriod {
  const ms = [...new Set(months.filter((m) => /^\d{4}-\d{2}$/.test(m)))].sort();
  if (!ms.length) return { label: null, month: null };
  const idx = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;
  const name = (i: number) => `${MONTHS[i % 12]} ${Math.floor(i / 12)}`;
  // group into contiguous runs
  const runs: [number, number][] = [];
  for (const m of ms) {
    const i = idx(m);
    const last = runs[runs.length - 1];
    if (last && i === last[1] + 1) last[1] = i;
    else runs.push([i, i]);
  }
  const fmt = ([a, b]: [number, number]) => {
    if (a === b) return name(a);
    const ya = Math.floor(a / 12);
    const yb = Math.floor(b / 12);
    if (ya === yb && a % 3 === 0 && b === a + 2) return `Q${a % 12 / 3 + 1} ${ya}`;
    if (ya === yb && a % 12 === 0 && b % 12 === 11) return `${ya}`;
    if (ya === yb && a % 6 === 0 && b === a + 5) return `H${(a % 12) / 6 + 1} ${ya}`;
    return ya === yb ? `${MONTHS[a % 12]}–${MONTHS[b % 12]} ${ya}` : `${name(a)} – ${name(b)}`;
  };
  const label = runs.length <= 2 ? runs.map(fmt).join(", ") : `${runs.slice(0, 2).map(fmt).join(", ")} +${runs.length - 2}`;
  return { label, month: ms[0] };
}

/** ISO date (YYYY-MM-DD) from a timestamp-ish string, or null. */
export function isoDate(v: unknown): string | null {
  if (typeof v !== "string" || !v) return null;
  const m = v.match(/^(\d{4}-\d{2}-\d{2})/);
  if (!m) return null;
  // reject impossible dates like 2026-02-30 (Postgres would fail the whole batch)
  const d = new Date(`${m[1]}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === m[1] ? m[1] : null;
}

/** Drop closing dates that can't be real: before opening, or more than ~18 months away (2126, 2099…). */
export function saneDates(opensAt: string | null, closesAt: string | null, now = new Date()) {
  const limit = new Date(now.getTime() + 550 * 86400000).toISOString().slice(0, 10);
  let closes = closesAt;
  if (closes && (closes > limit || (opensAt && closes < opensAt))) closes = null;
  return { opensAt, closesAt: closes };
}

// ------------------------------------------------- start period inference

const MONTH_WORDS: [RegExp, number][] = [
  [/\b(january|januar|janvier|enero|gennaio|jan)\b/i, 1],
  [/\b(february|februar|février|fevrier|febrero|febbraio|feb)\b/i, 2],
  [/\b(march|märz|maerz|mars|marzo|mar)\b/i, 3],
  [/\b(april|avril|abril|aprile|apr)\b/i, 4],
  [/\b(may|mai|mayo|maggio)\b/i, 5],
  [/\b(june|juni|juin|junio|giugno|jun)\b/i, 6],
  [/\b(july|juli|juillet|julio|luglio|jul)\b/i, 7],
  [/\b(august|août|aout|agosto|aug)\b/i, 8],
  [/\b(september|septembre|septiembre|settembre|sept?)\b/i, 9],
  [/\b(october|oktober|octobre|octubre|ottobre|oct|okt)\b/i, 10],
  [/\b(november|novembre|noviembre|nov)\b/i, 11],
  [/\b(december|dezember|décembre|decembre|diciembre|dicembre|dec|dez)\b/i, 12],
];

const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

/**
 * Start period hidden in a posting title: "Q1 2028 Internship", "Intern H1 2027", "M&A Intern | Q3 & Q4 2027",
 * "Praktikant M&A - ab Februar 2027", "Summer Analyst 2027", "2027 Spring Insight Programme".
 */
export function startFromTitle(text: string, jobType?: string): StartPeriod {
  const t = text.replace(/\s+/g, " ");
  // "Q1 2028", "Q3 & Q4 2027", "2027 Q2"
  let m = t.match(/\b((?:Q[1-4]\b\s*(?:&|and|\/|,|-|–|\+)?\s*)+)(20\d\d)\b/i);
  const qs = m ? [...m[1].matchAll(/Q([1-4])/gi)].map((x) => Number(x[1])) : [];
  let qy = m?.[2];
  if (!m) {
    m = t.match(/\b(20\d\d)\b\s*\bQ([1-4])\b/i);
    if (m) {
      qs.push(Number(m[2]));
      qy = m[1];
    }
  }
  if (qs.length && qy) {
    const a = Math.min(...qs);
    const b = Math.max(...qs);
    return { label: a === b ? `Q${a} ${qy}` : `Q${a}–Q${b} ${qy}`, month: ym(Number(qy), (a - 1) * 3 + 1) };
  }
  m = t.match(/\bH([12])\b[^0-9]{0,6}?\b(20\d\d)\b/i) ?? t.match(/\b(20\d\d)\b\s*\bH([12])\b/i);
  if (m) {
    const [h, y] = /^20/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
    return { label: `H${h} ${y}`, month: ym(Number(y), h === "1" ? 1 : 7) };
  }
  const year = t.match(/\b(202[5-9]|203\d)\b/)?.[1];
  // a month name right before the year ("ab Februar 2027", "January 2027"), or anywhere in
  // pipe-separated programme titles ("2027 | EMEA | Frankfurt | ... | Seasonal/Off Cycle Internship, Jan - March")
  if (year) {
    // "Jan-Jun 2027", "January – March 2027": the range starts with the first month
    for (const [re1, m1] of MONTH_WORDS) {
      for (const [re2, m2] of MONTH_WORDS) {
        if (m2 <= m1) continue;
        if (new RegExp(`${re1.source}\\.?\\s*(?:-|–|to|bis|until)\\s*${re2.source}\\.?[\\s,/-]{0,3}${year}`, "i").test(t)) {
          return { label: `${MONTHS[m1 - 1]}–${MONTHS[m2 - 1]} ${year}`, month: ym(Number(year), m1) };
        }
      }
    }
    const piped = (t.match(/\|/g) ?? []).length >= 2;
    const found: number[] = [];
    for (const [re, mo] of MONTH_WORDS) {
      const near = new RegExp(`${re.source}\\.?[\\s,/-]{0,3}${year}`, "i");
      if (near.test(t) || (piped && re.test(t))) found.push(mo);
    }
    if (found.length === 1 || (found.length > 1 && !piped)) {
      const mo = Math.min(...found);
      return { label: `${MONTHS[mo - 1]} ${year}`, month: ym(Number(year), mo) };
    }
    if (found.length > 1) {
      const a = Math.min(...found);
      const b = Math.max(...found);
      return { label: `${MONTHS[a - 1]}–${MONTHS[b - 1]} ${year}`, month: ym(Number(year), a) };
    }
  }
  m = t.match(/\b(summer|sommer)\b[^0-9]{0,20}?\b(20\d\d)\b/i) ?? t.match(/\b(20\d\d)\b[^0-9]{0,30}?\b(summer|sommer)\b/i);
  if (m) {
    const y = /^20/.test(m[1]) ? m[1] : m[2];
    return { label: `Summer ${y}`, month: ym(Number(y), 6) };
  }
  m = t.match(/\b(spring|frühjahr)\b[^0-9]{0,30}?\b(20\d\d)\b/i) ?? t.match(/\b(20\d\d)\b[^0-9]{0,30}?\b(spring|frühjahr)\b/i);
  if (m) {
    const y = /^20/.test(m[1]) ? m[1] : m[2];
    return { label: `Spring ${y}`, month: ym(Number(y), 3) };
  }
  // a bare year on a summer / graduate / placement programme
  if (year && jobType === "Summer") return { label: `Summer ${year}`, month: ym(Number(year), 6) };
  if (year && (jobType === "Graduate" || jobType === "Placement")) return { label: year, month: ym(Number(year), 9) };
  if (year && jobType === "Spring week") return { label: `Spring ${year}`, month: ym(Number(year), 3) };
  return { label: null, month: null };
}

/** Fill a missing start period from the title, then from the programme type. */
/** Start years outside this window are typos or reference numbers ("Summer 2022", "2077"). */
function plausible(sp: StartPeriod): StartPeriod {
  const y = Number(sp.month?.slice(0, 4));
  const now = new Date().getUTCFullYear();
  return sp.month && (y < now - 1 || y > now + 3) ? { label: null, month: null } : sp;
}

export function fillStart<T extends { startPeriod: string | null; startMonth: string | null; title: string; titleHint?: string | null;
  note?: string | null; jobType: string; season?: number | null; opensAt: string | null; startEstimated?: boolean }>(l: T): T {
  if (l.startPeriod) {
    const ok = plausible({ label: l.startPeriod, month: l.startMonth });
    if (ok.label) return l;
    l.startPeriod = null;
    l.startMonth = null;
  }
  let s = plausible(startFromTitle(`${l.title} ${l.titleHint ?? ""}`, l.jobType));
  // tracker notes like "Q2 2027" or "M&A Intern | Q3 & Q4 2027" (not "Application deadline: 30th November 2026")
  if (!s.label && l.note && !/deadline|frist/i.test(l.note)) s = plausible(startFromTitle(l.note, l.jobType));
  if (!s.label) s = plausible(startFromType(l.jobType, { season: l.season, opensAt: l.opensAt }));
  if (s.label) {
    l.startPeriod = s.label;
    l.startMonth = s.month;
    l.startEstimated = true;
  }
  return l;
}

/**
 * Last resort from the programme type: Trackr lists programmes per recruiting season (summer 2027 etc.);
 * a summer internship opening in the autumn is for the following summer.
 */
export function startFromType(jobType: string, opts: { season?: number | null; opensAt?: string | null }): StartPeriod {
  let year = opts.season ?? null;
  if (!year && jobType === "Summer" && opts.opensAt) {
    const [y, mo] = opts.opensAt.split("-").map(Number);
    year = mo >= 7 ? y + 1 : y;
  }
  if (!year) return { label: null, month: null };
  if (jobType === "Summer") return { label: `Summer ${year}`, month: ym(year, 6) };
  if (jobType === "Graduate" || jobType === "Placement") return { label: String(year), month: ym(year, 9) };
  return { label: null, month: null };
}
