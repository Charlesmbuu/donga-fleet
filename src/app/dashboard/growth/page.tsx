import type { Metadata } from "next";
import { GrowthWorkspacePage } from "@/components/growth/growth-workspace-page";

export const metadata: Metadata = { title: "Customer and growth" };

export default function GrowthPage() {
  return <GrowthWorkspacePage />;
}
