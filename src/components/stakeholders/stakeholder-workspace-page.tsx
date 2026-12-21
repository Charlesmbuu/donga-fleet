"use client";

import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { useWorkspace } from "@/lib/supabase/use-workspace";
import { StakeholderManagement } from "@/components/stakeholders/stakeholder-management";

export function StakeholderWorkspacePage() {
  const workspace = useWorkspace();

  return (
    <WorkspaceGate
      state={workspace}
      title="Stakeholder management"
      description="Maintain stakeholder relationships, agreement proposals, ownership arrangements, approval history, and controlled portal access."
    >
      {(access) => <StakeholderManagement access={access} />}
    </WorkspaceGate>
  );
}
