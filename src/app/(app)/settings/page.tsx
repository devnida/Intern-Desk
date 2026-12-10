import { PageHeader } from "@/components/ui";
import { DataView } from "./data-view";

export const metadata = { title: "Your data · Intern Desk" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Your data" sub="Everything you add stays in this browser. Back it up to move it to another device." />
      <DataView />
    </>
  );
}
