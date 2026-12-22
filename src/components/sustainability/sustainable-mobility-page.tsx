"use client";

import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { useWorkspace } from "@/lib/supabase/use-workspace";
import { SustainableMobilityWorkspace } from "@/components/sustainability/sustainable-mobility-workspace";

export function SustainableMobilityPage() {
  const workspace = useWorkspace();

  return (
    <WorkspaceGate
      state={workspace}
      title="Sustainable mobility"
      description="Record motorcycle energy use, distance, maintenance downtime, and sourced emissions factors without mixing environmental measures into financial accounting."
    >
      {(access) => <SustainableMobilityWorkspace access={access} />}
    </WorkspaceGate>
  );
}
