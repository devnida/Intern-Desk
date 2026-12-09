import type { Category, JobType, Requirements, SourceId } from "../../src/lib/meta";

export type Listing = {
  source: SourceId;
  extId: string;
  title: string;
  company: string;
  /** display locations, e.g. ["Frankfurt", "Munich"] or ["Paris, France"] */
  locations: string[];
  countries: string[];
  category: Category;
  subcategory: string | null;
  jobType: JobType;
  startPeriod: string | null;
  /** YYYY-MM, for sorting */
  startMonth: string | null;
  opensAt: string | null;
  closesAt: string | null;
  rolling: boolean | null;
  /** best link to apply (employer page), if the tracker gives one */
  applyUrl: string | null;
  /** link back to the tracker */
  sourceUrl: string;
  requirements: Requirements | null;
  note: string | null;
  /** the tracker itself marks the role as closed */
  sourceClosed: boolean;
  company_info?: CompanyInfo;
  /** recruiting season the tracker files the role under (Trackr) */
  season?: number | null;
  /** extra text to look for a start period in (e.g. the original posting title) */
  titleHint?: string | null;
  /** start period guessed from title / programme type, not stated by the tracker */
  startEstimated?: boolean;
};

export type CompanyInfo = {
  name: string;
  tier?: string | null;
  website?: string | null;
  careersUrl?: string | null;
  hrEmail?: string | null;
};

export type FetchResult = {
  listings: Listing[];
  /** companies known to the tracker even without open roles (Emergers) */
  companies: CompanyInfo[];
  /** true only when we are sure we saw the whole tracker: enables "closed" detection */
  complete: boolean;
  info?: string;
};

export type Source = { id: SourceId; fetch: () => Promise<FetchResult> };
