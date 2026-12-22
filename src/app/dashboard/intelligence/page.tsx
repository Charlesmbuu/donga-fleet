import type { Metadata } from "next";
import { BusinessIntelligencePage } from "@/components/intelligence/business-intelligence-page";

export const metadata: Metadata = { title: "Business intelligence" };

export default function IntelligenceRoute() {
  return <BusinessIntelligencePage />;
}
