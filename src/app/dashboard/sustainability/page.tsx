import type { Metadata } from "next";
import { SustainableMobilityPage } from "@/components/sustainability/sustainable-mobility-page";

export const metadata: Metadata = { title: "Sustainable mobility" };

export default function SustainabilityRoute() {
  return <SustainableMobilityPage />;
}
