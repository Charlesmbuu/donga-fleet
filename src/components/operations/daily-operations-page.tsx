"use client";

import { DailyOperationsWorkspace } from "@/components/operations/daily-operations-workspace";
import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { useWorkspace } from "@/lib/supabase/use-workspace";

export function DailyOperationsPage() {
  const workspace = useWorkspace();

  return (
    <WorkspaceGate
      state={workspace}
      title="Daily operations"
      description="Open shifts, record rider activity and evidence, reconcile remittances, review discrepancies, and track motorcycle activity."
    >
      {(access) => <DailyOperationsWorkspace access={access} />}
    </WorkspaceGate>
  );
}
