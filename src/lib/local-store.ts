"use client";

// The visitor's own data (stages, notes, checklist, hidden items) lives only in this browser's
// localStorage. Nothing personal is ever sent to the server.

import { useSyncExternalStore } from "react";
import { CATEGORIES, CHECKLIST, isStage, type Stage } from "./meta";
import { snapOf, type JobSnap } from "./catalog";

export { snapOf, type JobSnap };

export type StageEvent = { stage: Stage; at: string };

export type AppRecord = {
  stage: Stage;
  notes: string;
  contact: string;
  /** reminder day, YYYY-MM-DD */
  follow_up: string | null;
  /** ISO timestamp */
  applied_at: string | null;
  checklist: Record<string, boolean>;
  updated_at: string;
  /** every stage change, for the statistics */
  events: StageEvent[];
  snap: JobSnap | null;
};

export type LocalData = {
  v: 1;
  apps: Record<string, AppRecord>;
  hidden: {
    companies: Record<string, { label: string; at: string }>;
    categories: Record<string, { at: string }>;
  };
  companyNotes: Record<string, string>;
};

const KEY = "intern-desk:v1";
const EMPTY: LocalData = Object.freeze({ v: 1, apps: {}, hidden: { companies: {}, categories: {} }, companyNotes: {} }) as LocalData;

// ------------------------------------------------------------ validation

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const iso = (v: unknown) => (typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : null);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const idKey = (k: string) => /^\d{1,9}$/.test(k) && Number(k) > 0;
const strList = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").map((x) => x.slice(0, 120)).slice(0, max) : []);

function cleanSnap(v: unknown): JobSnap | null {
  if (!isObj(v) || typeof v.title !== "string") return null;
  return {
    title: str(v.title, 300),
    company: str(v.company, 200),
    company_id: typeof v.company_id === "number" && Number.isSafeInteger(v.company_id) ? v.company_id : null,
    category: str(v.category, 80) || "Other",
    job_type: str(v.job_type, 80) || "Other",
    countries: strList(v.countries, 20),
    locations: strList(v.locations, 20),
    start_period: str(v.start_period, 60) || null,
    closes_at: day(v.closes_at),
    apply_url: typeof v.apply_url === "string" && /^https?:\/\//.test(v.apply_url) ? v.apply_url.slice(0, 2000) : null,
  };
}

function cleanApp(v: unknown): AppRecord | null {
  if (!isObj(v) || !isStage(v.stage)) return null;
  const checklist: Record<string, boolean> = {};
  if (isObj(v.checklist)) for (const c of CHECKLIST) if (typeof v.checklist[c.key] === "boolean") checklist[c.key] = v.checklist[c.key] as boolean;
  const events = Array.isArray(v.events)
    ? v.events.filter((e): e is StageEvent => isObj(e) && isStage(e.stage) && iso(e.at) !== null).slice(-200).map((e) => ({ stage: e.stage, at: e.at }))
    : [];
  return {
    stage: v.stage,
    notes: str(v.notes, 10000),
    contact: str(v.contact, 500),
    follow_up: day(v.follow_up),
    applied_at: iso(v.applied_at),
    checklist,
    updated_at: iso(v.updated_at) ?? new Date(0).toISOString(),
    events,
    snap: cleanSnap(v.snap),
  };
}

/** Accepts anything (old versions, hand-edited backups) and keeps only valid entries. */
export function cleanData(raw: unknown): LocalData {
  if (!isObj(raw)) return EMPTY;
  const out: LocalData = { v: 1, apps: {}, hidden: { companies: {}, categories: {} }, companyNotes: {} };
  if (isObj(raw.apps))
    for (const [k, v] of Object.entries(raw.apps)) {
      const a = idKey(k) ? cleanApp(v) : null;
      if (a) out.apps[k] = a;
    }
  const hidden = isObj(raw.hidden) ? raw.hidden : {};
  if (isObj(hidden.companies))
    for (const [k, v] of Object.entries(hidden.companies))
      if (idKey(k) && isObj(v)) out.hidden.companies[k] = { label: str(v.label, 200) || k, at: iso(v.at) ?? new Date(0).toISOString() };
  if (isObj(hidden.categories))
    for (const [k, v] of Object.entries(hidden.categories))
      if ((CATEGORIES as readonly string[]).includes(k)) out.hidden.categories[k] = { at: (isObj(v) && iso(v.at)) || new Date(0).toISOString() };
  if (isObj(raw.companyNotes))
    for (const [k, v] of Object.entries(raw.companyNotes)) if (idKey(k) && typeof v === "string" && v) out.companyNotes[k] = v.slice(0, 10000);
  return out;
}

// ----------------------------------------------------------------- store

let cache: LocalData | null = null;
let persistent = true;
let saveError: string | null = null;
const listeners = new Set<() => void>();

function load(): LocalData {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    persistent = false;
    return EMPTY;
  }
  if (!raw) return EMPTY;
  try {
    return cleanData(JSON.parse(raw));
  } catch {
    // unreadable: keep a copy instead of overwriting it with the next change
    try {
      window.localStorage.setItem(`${KEY}:corrupt-${Date.now()}`, raw);
      window.localStorage.removeItem(KEY);
    } catch {}
    return EMPTY;
  }
}

function snapshot(): LocalData {
  if (!cache) cache = load();
  return cache;
}

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // another tab changed the data
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) {
      cache = load();
      emit();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Saves and notifies; false when the browser refused to store it (it then lasts until reload). */
function commit(next: LocalData): boolean {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
    persistent = true;
    saveError = null;
  } catch (e) {
    persistent = false;
    saveError = e instanceof Error && e.name === "QuotaExceededError" ? "Browser storage is full" : "This browser doesn't allow saving data";
  }
  emit();
  return persistent;
}

function update(fn: (d: LocalData) => LocalData): boolean {
  return commit(fn(snapshot()));
}

/** The visitor's data; empty during the server render and hydration. */
export function useLocalData(): LocalData {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

const noop = () => () => {};
/** False on the server and during hydration, true once the browser's data can be read. */
export function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

/** Null when saving works, otherwise why it doesn't. */
export function useSaveProblem(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => (persistent ? null : (saveError ?? "This browser doesn't allow saving data")),
    () => null,
  );
}

// --------------------------------------------------------------- actions

const RESET_APPLIED: Stage[] = ["new", "interested", "discarded"];

function blank(snap: JobSnap | null, now: string): AppRecord {
  return { stage: "new", notes: "", contact: "", follow_up: null, applied_at: null, checklist: {}, updated_at: now, events: [], snap };
}

/**
 * Stage change: logs real changes; the applied date is cleared for stages before applying.
 * Quick changes (menus, board) set it to now when moving to Applied; the details form sets the
 * typed day, else keeps the existing date, else now.
 */
function withStage(a: AppRecord, stage: Stage, now: string, form?: { appliedDay: string | null }): AppRecord {
  const events = a.stage !== stage ? [...a.events, { stage, at: now }] : a.events;
  let applied_at: string | null;
  if (RESET_APPLIED.includes(stage)) applied_at = null;
  // a calendar day: midday UTC keeps it on that day across Europe
  // an emptied field clears the date, except when the role is only now being marked applied
  else if (form) applied_at = form.appliedDay ? `${form.appliedDay}T12:00:00.000Z` : stage === "applied" && a.stage !== "applied" ? now : null;
  else applied_at = a.applied_at ?? (stage === "applied" ? now : null);
  return { ...a, stage, events, applied_at, updated_at: now };
}

export function setStages(jobs: { id: number; snap: JobSnap | null }[], stage: Stage) {
  const now = new Date().toISOString();
  update((d) => {
    const apps = { ...d.apps };
    for (const j of jobs.slice(0, 2000)) {
      const k = String(j.id);
      const prev = apps[k] ?? blank(j.snap, now);
      apps[k] = { ...withStage(prev, stage, now), snap: j.snap ?? prev.snap };
    }
    return { ...d, apps };
  });
}

export function saveDetails(
  id: number,
  snap: JobSnap | null,
  v: { stage: Stage; notes: string; contact: string; follow_up: string; applied_on: string },
) {
  const now = new Date().toISOString();
  return update((d) => {
    const prev = d.apps[String(id)] ?? blank(snap, now);
    const staged = withStage(prev, v.stage, now, { appliedDay: day(v.applied_on) });
    return {
      ...d,
      apps: {
        ...d.apps,
        [String(id)]: {
          ...staged,
          notes: v.notes.slice(0, 10000),
          contact: v.contact.slice(0, 500),
          follow_up: day(v.follow_up),
          snap: snap ?? prev.snap,
        },
      },
    };
  });
}

export function toggleChecklist(id: number, snap: JobSnap | null, key: string, done: boolean) {
  if (!CHECKLIST.some((c) => c.key === key)) return;
  const now = new Date().toISOString();
  update((d) => {
    const prev = d.apps[String(id)] ?? blank(snap, now);
    // ticking a document on a brand-new role means you're working on it
    const staged = prev.stage === "new" ? withStage(prev, "interested", now) : prev;
    return {
      ...d,
      apps: { ...d.apps, [String(id)]: { ...staged, checklist: { ...staged.checklist, [key]: done }, updated_at: now, snap: snap ?? prev.snap } },
    };
  });
}

export function hideCompany(id: number, label: string) {
  update((d) => ({ ...d, hidden: { ...d.hidden, companies: { ...d.hidden.companies, [String(id)]: { label, at: new Date().toISOString() } } } }));
}

export function unhideCompany(id: number) {
  update((d) => {
    const companies = { ...d.hidden.companies };
    delete companies[String(id)];
    return { ...d, hidden: { ...d.hidden, companies } };
  });
}

export function hideCategory(category: string) {
  if (!(CATEGORIES as readonly string[]).includes(category)) return;
  update((d) => ({ ...d, hidden: { ...d.hidden, categories: { ...d.hidden.categories, [category]: { at: new Date().toISOString() } } } }));
}

export function unhideCategory(category: string) {
  update((d) => {
    const categories = { ...d.hidden.categories };
    delete categories[category];
    return { ...d, hidden: { ...d.hidden, categories } };
  });
}

export function saveCompanyNotes(id: number, notes: string) {
  update((d) => {
    const companyNotes = { ...d.companyNotes };
    if (notes.trim()) companyNotes[String(id)] = notes.slice(0, 10000);
    else delete companyNotes[String(id)];
    return { ...d, companyNotes };
  });
}

// ---------------------------------------------------------------- backup

export function exportBackup(): string {
  return JSON.stringify({ app: "intern-desk", exported_at: new Date().toISOString(), ...snapshot() }, null, 2);
}

/** Reads and validates a backup file without applying it. */
export function parseBackup(text: string): LocalData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("This isn't an Intern Desk backup (invalid JSON)");
  }
  if (!isObj(parsed) || !isObj(parsed.apps)) throw new Error("This isn't an Intern Desk backup");
  const data = cleanData(parsed);
  const entries = Object.keys(parsed.apps).length + (isObj(parsed.companyNotes) ? Object.keys(parsed.companyNotes).length : 0);
  if (entries > 0 && Object.keys(data.apps).length + Object.keys(data.companyNotes).length === 0)
    throw new Error("None of the roles in this file could be read, so nothing was restored");
  return data;
}

/** Replaces this browser's data with a parsed backup. */
export function restoreBackup(data: LocalData): boolean {
  return commit(data);
}

export function clearAll() {
  commit({ v: 1, apps: {}, hidden: { companies: {}, categories: {} }, companyNotes: {} });
}
