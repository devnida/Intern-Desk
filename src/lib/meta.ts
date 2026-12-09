// Shared constants for the web app and the sync script (no server-only imports here).

export const SOURCES = ["trackr_uk", "trackr_de", "emergers_ib", "emergers_pe", "trakvia"] as const;
export type SourceId = (typeof SOURCES)[number];

export const SOURCE_META: Record<SourceId, { label: string; short: string; site: string; url: string; color: string }> = {
  trackr_uk: {
    label: "Trackr · UK off-cycle",
    short: "Trackr UK",
    site: "Trackr",
    url: "https://app.the-trackr.com/uk-finance/off-cycle-internships",
    color: "#2f6bff",
  },
  trackr_de: {
    label: "Trackr · Germany off-cycle",
    short: "Trackr DE",
    site: "Trackr",
    url: "https://app.the-trackr.com/germany-finance/off-cycle-internships",
    color: "#14a3c7",
  },
  emergers_ib: {
    label: "Emergers · IB",
    short: "Emergers IB",
    site: "Emergers",
    url: "https://tracker.emergers.de/ib",
    color: "#7b5cf0",
  },
  emergers_pe: {
    label: "Emergers · PE",
    short: "Emergers PE",
    site: "Emergers",
    url: "https://tracker.emergers.de/pe",
    color: "#9333ea",
  },
  trakvia: {
    label: "Trakvia · Europe",
    short: "Trakvia",
    site: "Trakvia",
    url: "https://www.trakvia.de/en/tracker",
    color: "#e5862f",
  },
};

export function isSource(v: unknown): v is SourceId {
  return typeof v === "string" && (SOURCES as readonly string[]).includes(v);
}

/** Unified category taxonomy across all trackers. */
export const CATEGORIES = [
  "Investment Banking",
  "Private Equity",
  "Venture Capital",
  "Private Credit",
  "Real Assets",
  "Asset Management",
  "Hedge Funds & Quant",
  "Sales & Trading",
  "Research",
  "Corporate & Private Banking",
  "Wealth Management",
  "Insurance",
  "Consulting",
  "Audit, Tax & Accounting",
  "Corporate Finance",
  "Risk & Compliance",
  "Operations & Corporate Functions",
  "Technology",
  "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const JOB_TYPES = ["Off-cycle", "Summer", "Spring week", "Working student", "Internship", "Graduate", "Other"] as const;
export type JobType = (typeof JOB_TYPES)[number];

export const STAGES = ["new", "interested", "applied", "interview", "offer", "rejected", "discarded"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_META: Record<Stage, { label: string; short: string; tone: string }> = {
  new: { label: "New", short: "New", tone: "rose" },
  interested: { label: "Interested", short: "Interested", tone: "violet" },
  applied: { label: "Applied", short: "Applied", tone: "cyan" },
  interview: { label: "Interview", short: "Interview", tone: "lavender" },
  offer: { label: "Offer", short: "Offer", tone: "green" },
  rejected: { label: "Rejected", short: "Rejected", tone: "orange" },
  discarded: { label: "Discarded", short: "Discarded", tone: "gray" },
};

export function isStage(v: unknown): v is Stage {
  return typeof v === "string" && (STAGES as readonly string[]).includes(v);
}

/** Application checklist (idea: documents/steps per application). */
export const CHECKLIST = [
  { key: "cv", label: "CV" },
  { key: "cover_letter", label: "Cover letter" },
  { key: "written_answers", label: "Written answers" },
  { key: "online_test", label: "Online test" },
  { key: "video_interview", label: "Video interview" },
  { key: "networking", label: "Networking / referral" },
] as const;
export type ChecklistKey = (typeof CHECKLIST)[number]["key"];

/** What the employer asks for, as reported by the tracker (Trackr only). */
export type Requirement = "required" | "optional" | "no";
export type Requirements = Partial<Record<"cv" | "cover_letter" | "written_answers", Requirement>>;
