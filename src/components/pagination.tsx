import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

function pages(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | "…")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push("…");
  for (let i = start; i <= end; i++) out.push(i);
  if (end < total - 1) out.push("…");
  out.push(total);
  return out;
}

export function Pagination({ page, total, hrefFor }: { page: number; total: number; hrefFor: (p: number) => string }) {
  if (total <= 1) return null;
  const cell = "flex h-10 min-w-10 items-center justify-center border-r border-line px-3 text-sm last:border-r-0";
  return (
    <nav aria-label="Pagination" className="flex justify-center py-6">
      <div className="flex overflow-hidden rounded-lg border border-line">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className={`${cell} gap-2 hover:bg-soft`}>
            <ArrowLeft className="size-4" /> <span className="hidden sm:inline">Previous</span>
          </Link>
        ) : (
          <span className={`${cell} gap-2 text-muted/60`}>
            <ArrowLeft className="size-4" /> <span className="hidden sm:inline">Previous</span>
          </span>
        )}
        {pages(page, total).map((p, i) =>
          p === "…" ? (
            <span key={`e${i}`} className={`${cell} text-muted`}>
              …
            </span>
          ) : (
            <Link
              key={p}
              href={hrefFor(p)}
              aria-current={p === page ? "page" : undefined}
              className={`${cell} ${p === page ? "bg-soft font-medium" : "hover:bg-soft"}`}
            >
              {p}
            </Link>
          ),
        )}
        {page < total ? (
          <Link href={hrefFor(page + 1)} className={`${cell} gap-2 hover:bg-soft`}>
            <span className="hidden sm:inline">Next</span> <ArrowRight className="size-4" />
          </Link>
        ) : (
          <span className={`${cell} gap-2 text-muted/60`}>
            <span className="hidden sm:inline">Next</span> <ArrowRight className="size-4" />
          </span>
        )}
      </div>
    </nav>
  );
}
