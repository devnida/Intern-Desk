import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/ui";
import { CompaniesView } from "./companies-view";

export const metadata = { title: "Companies · Intern Desk" };

export default function CompaniesPage() {
  return (
    <>
      <PageHeader title="Companies" sub="Every employer across the trackers, with your history there." />
      <Suspense fallback={<Skeleton rows={10} />}>
        <CompaniesView />
      </Suspense>
    </>
  );
}
