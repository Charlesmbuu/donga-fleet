"use client";

import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { useWorkspace } from "@/lib/supabase/use-workspace";
import { GrowthManagement } from "@/components/growth/growth-management";
import { MobilityDispatchWorkspace } from "@/components/growth/mobility-dispatch-workspace";

export function GrowthWorkspacePage() {
  const workspace = useWorkspace();

  return (
    <WorkspaceGate
      state={workspace}
      title="Customer and growth"
      description="Publish verified service listings, maintain customer history, and process service, partnership, and rider recruitment enquiries."
    >
      {(access) => (
        <div className="space-y-8">
          <GrowthManagement access={access} />
          <MobilityDispatchWorkspace access={access} />
        </div>
      )}
    </WorkspaceGate>
  );
}
