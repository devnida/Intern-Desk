"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="max-w-md text-sm text-muted">
        The page couldn&apos;t be loaded. Try again; if it keeps happening the database may be unreachable.
        {error.digest && <span className="mt-1 block text-xs">Reference: {error.digest}</span>}
      </p>
      <div className="flex gap-2">
        <button onClick={reset} className="flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-black">
          <RotateCcw className="size-4" /> Try again
        </button>
        <Link href="/" className="rounded-lg border border-line px-4 py-2 text-sm hover:bg-soft">
          Go to Today
        </Link>
      </div>
    </div>
  );
}
