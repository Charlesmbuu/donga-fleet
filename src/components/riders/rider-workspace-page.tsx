"use client";

import { RiderManagement } from "@/components/riders/rider-management";
import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { useWorkspace } from "@/lib/supabase/use-workspace";

export function RiderWorkspacePage() {
  const workspace = useWorkspace();

  return (
    <WorkspaceGate
      state={workspace}
      title="Rider management"
      description="Maintain rider profiles, availability, assignments, agreements, attendance, incidents, private documents, and transaction statements."
    >
      {(access) => <RiderManagement access={access} />}
    </WorkspaceGate>
  );
}
