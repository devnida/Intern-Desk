"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, X } from "lucide-react";
import { startBucketLabel } from "@/lib/filters";

/** Periods of one year, in calendar order: they sit side by side in the picker. */
const ROW: { suffix: string; label: string; key: (y: string) => string }[] = [
  { suffix: "Q1", label: "Q1", key: (y) => `${y}-Q1` },
  { suffix: "spring", label: "Spring", key: (y) => `spring-${y}` },
  { suffix: "Q2", label: "Q2", key: (y) => `${y}-Q2` },
  { suffix: "summer", label: "Summer", key: (y) => `summer-${y}` },
  { suffix: "Q3", label: "Q3", key: (y) => `${y}-Q3` },
  { suffix: "Q4", label: "Q4", key: (y) => `${y}-Q4` },
  { suffix: "year", label: "Year only", key: (y) => `year-${y}` },
];

function summary(sel: string[]) {
  if (!sel.length) return "Any start";
  if (sel.length === 1) return startBucketLabel(sel[0]);
  // same year: "Q1 · Q2 2027"
  const years = new Set(sel.map((k) => k.match(/\d{4}/)?.[0] ?? ""));
  if (years.size === 1 && !years.has("")) {
    const y = [...years][0];
    const short = (k: string) => (k.startsWith("year-") ? "Year only" : startBucketLabel(k).replace(` ${y}`, ""));
    return `${sel.map(short).join(" · ")} ${y}`;
  }
  return `${sel.length} periods`;
}

export function StartPicker({
  value,
  options,
  onChange,
}: {
  value: string[];
  options: { key: string; n: number }[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // local copy so quick successive clicks build on each other before the URL catches up
  const [sel, setSel] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  if (prevValue.join() !== value.join()) {
    setPrevValue(value);
    setSel(value);
  }

  // fixed position computed from the button, kept inside the viewport (the page panels clip overflow)
  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth;
    const width = Math.min(560, vw - 24);
    const left = Math.max(12, Math.min(r.left, vw - width - 12));
    setPos({ top: r.bottom + 4, left, width, maxHeight: Math.max(200, window.innerHeight - r.bottom - 16) });
  };

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !panel.current?.contains(t))
        setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const count = Object.fromEntries(options.map((o) => [o.key, o.n]));
  // years with open roles, plus any year already selected (e.g. from a shared URL)
  const years = [
    ...new Set(
      [...options.map((o) => o.key), ...sel]
        .map((k) => k.match(/\d{4}/)?.[0])
        .filter((y): y is string => !!y),
    ),
  ].sort();
  const selected = new Set(sel);
  const toggle = (k: string) => {
    const next = new Set(selected);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    // keep calendar order in the URL
    const order = [
      "immediate",
      ...years.flatMap((y) => ROW.map((r) => r.key(y))),
      "unknown",
    ];
    const list = order.filter((o) => next.has(o));
    setSel(list);
    onChange(list);
  };

  const chip = (k: string, label: string) => {
    const n = count[k] ?? 0;
    const on = selected.has(k);
    return (
      <button
        key={k}
        type="button"
        disabled={!n && !on}
        onClick={() => toggle(k)}
        aria-pressed={on}
        className={`flex min-w-0 flex-col items-center rounded-lg border px-1 py-1.5 text-xs transition disabled:cursor-default disabled:opacity-35 ${
          on
            ? "border-ink bg-ink text-white"
            : "border-line bg-panel hover:border-gray-bd hover:bg-soft"
        }`}
      >
        <span className="max-w-full truncate font-medium">{label}</span>
        <span
          className={`text-[10px] tabular-nums ${on ? "text-white/70" : "text-muted"}`}
        >
          {n || "–"}
        </span>
      </button>
    );
  };

  return (
    <div ref={ref} className="relative">
      <button
        ref={btn}
        type="button"
        onClick={() => {
          if (!open) place();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        className={`flex h-10 max-w-[240px] items-center gap-2 rounded-lg border bg-panel pr-7 pl-2.5 text-[13px] outline-none hover:border-gray-bd focus-visible:border-accent ${
          sel.length ? "border-ink/40 font-medium" : "border-line"
        }`}
      >
        <CalendarClock
          className="size-4 shrink-0 text-muted"
          strokeWidth={1.7}
        />
        <span className="truncate">{summary(sel)}</span>
        <span className="pointer-events-none absolute right-2.5 text-xs text-muted">
          ▾
        </span>
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={panel}
            style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}
            className="fixed z-50 overflow-y-auto rounded-xl border border-line bg-panel p-3 shadow-lg"
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold">When does it start?</p>
              {sel.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSel([]);
                    onChange([]);
                  }}
                  className="flex items-center gap-1 text-xs text-muted hover:text-ink"
                >
                  <X className="size-3" /> Clear
                </button>
              )}
            </div>
            <div className="mb-2 grid grid-cols-2 gap-1.5 sm:w-1/2">
              {chip("immediate", "Immediate")}
              {chip("unknown", "Not stated")}
            </div>
            <div className="space-y-1.5">
              {years.map((y) => (
                <div
                  key={y}
                  className="grid grid-cols-4 items-center gap-1 sm:grid-cols-[38px_repeat(7,minmax(0,1fr))]"
                >
                  <span className="col-span-4 text-xs font-semibold text-muted sm:col-span-1">{y}</span>
                  {ROW.map((r) => chip(r.key(y), r.label))}
                </div>
              ))}
            </div>
            <p className="mt-2.5 text-[11px] leading-snug text-muted">
              Pick several to combine them (e.g. Q1 + Q2). A period that spans
              several months counts in the quarter it starts in.
            </p>
          </div>,
          document.body,
        )}
    </div>
  );
}
