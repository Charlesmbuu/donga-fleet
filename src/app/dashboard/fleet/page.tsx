import type { Metadata } from "next";
import { FleetWorkspacePage } from "@/components/fleet/fleet-workspace-page";

export const metadata: Metadata = { title: "Fleet" };

export default function FleetPage() {
  return <FleetWorkspacePage />;
}
