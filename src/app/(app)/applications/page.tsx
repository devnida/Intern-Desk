import { PageHeader } from "@/components/ui";
import { ApplicationsView } from "./applications-view";

export const metadata = { title: "Applications · Intern Desk" };

export default function ApplicationsPage() {
  return (
    <>
      <PageHeader title="Applications" sub="Your pipeline and how it's going." />
      <ApplicationsView />
    </>
  );
}
