import type { Metadata } from "next";
import { StakeholderWorkspacePage } from "@/components/stakeholders/stakeholder-workspace-page";

export const metadata: Metadata = { title: "Stakeholders" };

export default function PartnersPage() {
  return <StakeholderWorkspacePage />;
}
