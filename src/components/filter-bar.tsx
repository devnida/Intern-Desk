"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search, Globe2, Tag as TagIcon, Shapes, Radio, Sparkles, CircleDot, X } from "lucide-react";
import { StartPicker } from "./start-picker";
import { CATEGORIES, JOB_TYPES, SOURCES, SOURCE_META } from "@/lib/meta";

function Select({
  icon: Icon,
  name,
  value,
  options,
  onChange,
  label,
}: {
  icon: typeof Search;
  name: string;
  value: string;
  options: string[][];
  onChange: (name: string, v: string) => void;
  label: string;
}) {
  return (
    <label className="relative flex items-center">
      <span className="sr-only">{label}</span>
      <Icon className="pointer-events-none absolute left-2.5 size-4 text-muted" strokeWidth={1.7} />
      <select
        value={value}
        onChange={(e) => onChange(name, e.target.value)}
        className={`h-10 max-w-[220px] appearance-none rounded-lg border bg-panel pr-7 pl-8 text-[13px] outline-none hover:border-gray-bd focus:border-accent ${
          value ? "border-ink/40 font-medium" : "border-line"
        }`}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2.5 text-xs text-muted">▾</span>
    </label>
  );
}

const FILTER_KEYS = ["q", "src", "cat", "type", "country", "start", "status", "fresh", "hidden", "stage", "closes"];

export function FilterBar({ countries, starts }: { countries: { country: string; n: number }[]; starts: { key: string; n: number }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const urlQ = sp.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  // follow the URL when it changes from elsewhere (sidebar links, back button, reset)
  const [prevUrlQ, setPrevUrlQ] = useState(urlQ);
  if (prevUrlQ !== urlQ) {
    setPrevUrlQ(urlQ);
    setQ(urlQ);
  }
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Always start from the live URL, never from a params snapshot captured by a timer. */
  const update = (name: string, v: string) => {
    const next = new URLSearchParams(window.location.search);
    if (v) next.set(name, v);
    else next.delete(name);
    next.delete("page");
    start(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  // debounce only what the user types
  const onType = (v: string) => {
    setQ(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      const live = new URLSearchParams(window.location.search).get("q") ?? "";
      if (live !== v.trim()) update("q", v.trim());
    }, 350);
  };
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const active = FILTER_KEYS.some((k) => sp.get(k));
  const reset = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setQ("");
    const live = new URLSearchParams(window.location.search);
    const next = new URLSearchParams();
    for (const k of ["sort", "dir"]) if (live.get(k)) next.set(k, live.get(k)!);
    start(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  return (
    <div className={`flex flex-wrap items-center gap-2.5 transition-opacity ${pending ? "opacity-60" : ""}`}>
      <label className="relative flex min-w-[200px] flex-1 items-center">
        <span className="sr-only">Search</span>
        <Search className="pointer-events-none absolute left-2.5 size-4 text-muted" strokeWidth={1.7} />
        <input
          value={q}
          onChange={(e) => onType(e.target.value)}
          placeholder="Search role, company, city"
          className="h-10 w-full rounded-lg border border-line pr-3 pl-8 text-[13px] outline-none hover:border-gray-bd focus:border-accent"
        />
      </label>
      <Select
        icon={Radio}
        name="src"
        label="Tracker"
        value={sp.get("src") ?? ""}
        options={[["", "All trackers"], ...SOURCES.map((s) => [s, SOURCE_META[s].label])]}
        onChange={update}
      />
      <Select
        icon={TagIcon}
        name="cat"
        label="Category"
        value={sp.get("cat") ?? ""}
        options={[["", "All categories"], ...CATEGORIES.map((c) => [c, c])]}
        onChange={update}
      />
      <Select
        icon={Shapes}
        name="type"
        label="Type"
        value={sp.get("type") ?? ""}
        options={[["", "All types"], ...JOB_TYPES.map((t) => [t, t])]}
        onChange={update}
      />
      <Select
        icon={Globe2}
        name="country"
        label="Country"
        value={sp.get("country") ?? ""}
        options={[["", "All countries"], ...countries.map((c) => [c.country, `${c.country} (${c.n})`])]}
        onChange={update}
      />
      <StartPicker
        value={(sp.get("start") ?? "").split(",").filter(Boolean)}
        options={starts}
        onChange={(next) => update("start", next.join(","))}
      />
      <Select
        icon={Sparkles}
        name="fresh"
        label="New"
        value={sp.get("fresh") ?? ""}
        options={[
          ["", "Any time"],
          ["sync", "New since last sync"],
          ["3", "New in last 3 days"],
          ["7", "New in last 7 days"],
        ]}
        onChange={update}
      />
      <Select
        icon={CircleDot}
        name="status"
        label="Status"
        value={sp.get("status") ?? ""}
        options={[
          ["", "Open only"],
          ["closed", "Closed only"],
          ["all", "Open + closed"],
        ]}
        onChange={update}
      />
      <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-[13px] text-muted hover:border-gray-bd">
        <input
          type="checkbox"
          checked={sp.get("hidden") === "1"}
          onChange={(e) => update("hidden", e.target.checked ? "1" : "")}
          className="size-3.5 accent-ink"
        />
        Show hidden
      </label>
      {active && (
        <button onClick={reset} className="flex h-10 items-center gap-1 rounded-lg px-2 text-[13px] text-muted hover:text-ink">
          <X className="size-4" /> Reset
        </button>
      )}
    </div>
  );
}
