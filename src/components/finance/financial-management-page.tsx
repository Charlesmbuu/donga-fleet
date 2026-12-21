"use client";

import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { useWorkspace } from "@/lib/supabase/use-workspace";
import { FinancialManagementWorkspace } from "@/components/finance/financial-management-workspace";

export function FinancialManagementPage() {
  const workspace = useWorkspace();

  return (
    <WorkspaceGate
      state={workspace}
      title="Financial management"
      description="Record verified transactions, review posted accounts, reconcile cash balances, and track configurable financial targets."
    >
      {(access) => <FinancialManagementWorkspace access={access} />}
    </WorkspaceGate>
  );
}
