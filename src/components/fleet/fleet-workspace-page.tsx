"use client";

import { FleetManagement } from "@/components/fleet/fleet-management";
import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { useWorkspace } from "@/lib/supabase/use-workspace";

export function FleetWorkspacePage() {
  const workspace = useWorkspace();

  return (
    <WorkspaceGate
      state={workspace}
      title="Fleet management"
      description="Register motorcycles, protect legal records, and keep service, compliance, assignment, and odometer history current."
    >
      {(access) => <FleetManagement access={access} />}
    </WorkspaceGate>
  );
}
