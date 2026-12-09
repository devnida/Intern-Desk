import { Suspense } from "react";
import { Sidebar } from "@/components/sidebar";
import { requireSession } from "@/lib/auth";
import { trackerCounts } from "@/lib/queries";

async function SidebarWithCounts() {
  await requireSession();
  const counts = await trackerCounts();
  return <Sidebar counts={counts} />;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen p-0 md:p-3">
      <div className="mx-auto flex min-h-[calc(100vh-1.5rem)] max-w-[1720px] flex-col overflow-hidden bg-sidebar md:flex-row md:rounded-3xl">
        <Suspense fallback={<aside className="shrink-0 bg-sidebar md:w-56" />}>
          <SidebarWithCounts />
        </Suspense>
        <main className="min-w-0 flex-1 bg-panel md:my-3 md:mr-3 md:rounded-2xl md:border md:border-line">{children}</main>
      </div>
    </div>
  );
}
