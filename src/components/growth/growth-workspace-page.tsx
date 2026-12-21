"use client";

import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { useWorkspace } from "@/lib/supabase/use-workspace";
import { GrowthManagement } from "@/components/growth/growth-management";

export function GrowthWorkspacePage() {
  const workspace = useWorkspace();

  return (
    <WorkspaceGate
      state={workspace}
      title="Customer and growth"
      description="Publish verified service listings, maintain customer history, and process service, partnership, and rider recruitment enquiries."
    >
      {(access) => <GrowthManagement access={access} />}
    </WorkspaceGate>
  );
}
