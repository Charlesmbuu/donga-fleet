import type { Metadata } from "next";
import { RiderWorkspacePage } from "@/components/riders/rider-workspace-page";

export const metadata: Metadata = { title: "Riders" };

export default function RidersPage() {
  return <RiderWorkspacePage />;
}
