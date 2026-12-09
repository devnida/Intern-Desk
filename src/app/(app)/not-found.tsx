import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="text-sm text-muted">This role or company doesn&apos;t exist (any more).</p>
      <Link href="/jobs" className="rounded-lg border border-line px-4 py-2 text-sm hover:bg-soft">
        Back to roles
      </Link>
    </div>
  );
}
