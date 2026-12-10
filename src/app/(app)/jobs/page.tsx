import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/ui";
import { SyncPill } from "@/components/sync-pill";
import { RolesView } from "./roles-view";

export const metadata = { title: "Roles · Intern Desk" };

export default function JobsPage() {
  return (
    <>
      <PageHeader title="Roles" sub="Every finance internship from five public trackers, deduplicated.">
        <SyncPill />
      </PageHeader>
      <Suspense fallback={<Skeleton rows={10} />}>
        <RolesView />
      </Suspense>
    </>
  );
}
