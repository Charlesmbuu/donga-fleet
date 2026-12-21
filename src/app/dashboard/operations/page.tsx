import type { Metadata } from "next";
import { DailyOperationsPage } from "@/components/operations/daily-operations-page";

export const metadata: Metadata = { title: "Daily Operations" };

export default function OperationsPage() {
  return <DailyOperationsPage />;
}
