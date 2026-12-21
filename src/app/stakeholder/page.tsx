import type { Metadata } from "next";
import { StakeholderPortal } from "@/components/stakeholders/stakeholder-portal";

export const metadata: Metadata = { title: "Stakeholder portal" };

export default function StakeholderPage() {
  return <StakeholderPortal />;
}
