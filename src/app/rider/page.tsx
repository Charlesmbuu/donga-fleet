import type { Metadata } from "next";
import { RiderMobilityWorkspace } from "@/components/riders/rider-mobility-workspace";

export const metadata: Metadata = { title: "Rider jobs" };

export default function RiderPage() {
  return <RiderMobilityWorkspace />;
}
