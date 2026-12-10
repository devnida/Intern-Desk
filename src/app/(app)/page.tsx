import { PageHeader } from "@/components/ui";
import { SyncPill } from "@/components/sync-pill";
import { TodayView } from "./today-view";

export const metadata = { title: "Today · Intern Desk" };

export default function TodayPage() {
  return (
    <>
      <PageHeader title="Today">
        <SyncPill />
      </PageHeader>
      <TodayView />
    </>
  );
}
