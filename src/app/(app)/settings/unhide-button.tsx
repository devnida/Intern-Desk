"use client";

import { useTransition } from "react";
import { unhide } from "@/app/actions";

export function UnhideButton({ kind, value }: { kind: "company" | "category"; value: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() => start(() => unhide(kind, value))}
      className="rounded-md border border-line px-2 py-1 text-xs text-muted hover:bg-soft hover:text-ink disabled:opacity-50"
    >
      Unhide
    </button>
  );
}
