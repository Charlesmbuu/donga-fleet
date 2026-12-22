"use client";

import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { useWorkspace } from "@/lib/supabase/use-workspace";
import { BusinessIntelligenceWorkspace } from "@/components/intelligence/business-intelligence-workspace";

export function BusinessIntelligencePage() {
  const workspace = useWorkspace();

  return (
    <WorkspaceGate
      state={workspace}
      title="Business intelligence"
      description="Review live operational alerts, verified financial summaries, configured targets, and transparent scenario estimates."
    >
      {(access) => <BusinessIntelligenceWorkspace access={access} />}
    </WorkspaceGate>
  );
}
