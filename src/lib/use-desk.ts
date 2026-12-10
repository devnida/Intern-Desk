"use client";

import { useMemo, useSyncExternalStore } from "react";
import { decodeCatalog, type Catalog, type CatalogJob, type JobRow, type WireCatalog } from "./catalog";
import { makeCtx, toRow, trackedRows, type Ctx } from "./job-logic";
import { useHydrated, useLocalData, type LocalData } from "./local-store";

// The public catalog is downloaded once per visit (it is cached by the CDN) and shared by every page.

type State = { data: Catalog | null; error: string | null; loading: boolean; at: number };

let state: State = { data: null, error: null, loading: false, at: 0 };
const listeners = new Set<() => void>();
const REFRESH_AFTER = 30 * 60 * 1000;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

async function load() {
  if (state.loading) return;
  set({ loading: true });
  try {
    const res = await fetch("/api/catalog");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    set({ data: decodeCatalog((await res.json()) as WireCatalog), error: null, loading: false, at: Date.now() });
  } catch (e) {
    set({ error: e instanceof Error ? e.message : "Network error", loading: false });
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (!state.data && !state.loading && !state.error) void load();
  // a tab left open overnight picks up the next sync
  const onVisible = () => {
    if (document.visibilityState === "visible" && state.data && Date.now() - state.at > REFRESH_AFTER) void load();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    listeners.delete(l);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

const SERVER: State = { data: null, error: null, loading: true, at: 0 };

export function useCatalog() {
  const s = useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER,
  );
  return { catalog: s.data, error: s.error, retry: () => void load() };
}

export type Desk = {
  catalog: Catalog;
  local: LocalData;
  ctx: Ctx;
  /** catalog roles with the visitor's stages merged in */
  rows: JobRow[];
  byId: Map<number, CatalogJob>;
  /** roles the visitor acted on (including ones no longer in the catalog) */
  tracked: JobRow[];
};

/** Catalog + this browser's data, or null while either is still loading. */
export function useDesk(): { desk: Desk | null; error: string | null; retry: () => void } {
  const { catalog, error, retry } = useCatalog();
  const local = useLocalData();
  const hydrated = useHydrated();
  const byId = useMemo(() => new Map((catalog?.jobs ?? []).map((j) => [j.id, j])), [catalog]);
  const desk = useMemo(() => {
    if (!catalog || !hydrated) return null;
    const ctx = makeCtx(catalog.new_since, local);
    return { catalog, local, ctx, rows: catalog.jobs.map((j) => toRow(j, ctx)), byId, tracked: trackedRows(byId, ctx) };
  }, [catalog, local, hydrated, byId]);
  return { desk, error, retry };
}
