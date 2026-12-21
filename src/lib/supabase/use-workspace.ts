"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type MembershipRecord = {
  organization_id: string;
  organization: { name: string } | { name: string }[] | null;
  role: {
    is_founder: boolean;
    role_permissions: {
      permissions: { key: string } | { key: string }[] | null;
    }[];
  } | null;
};

export type OrganizationAccess = {
  id: string;
  name: string;
  isFounder: boolean;
  permissions: string[];
};

export type WorkspaceAccess = {
  client: SupabaseClient;
  userId: string;
  organization: OrganizationAccess;
};

export type WorkspaceState = {
  client: SupabaseClient | null;
  userId: string | null;
  organizations: OrganizationAccess[];
  organizationId: string;
  setOrganizationId: (id: string) => void;
  loading: boolean;
  error: string | null;
  setError: (message: string | null) => void;
  refresh: () => void;
};

export function useWorkspace(): WorkspaceState {
  const [client] = useState(() => createBrowserSupabaseClient());
  const [userId, setUserId] = useState<string | null>(null);
  const [organizations, setOrganizations] = useState<OrganizationAccess[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);

  const refresh = useCallback(() => {
    setRequestNumber((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadWorkspace() {
      setLoading(true);
      setError(null);
      setUserId(null);
      setOrganizations([]);

      try {
        if (!client) return;

        const { data: authData, error: authError } =
          await client.auth.getUser();
        if (!active) return;
        if (authError && authError.name !== "AuthSessionMissingError") {
          setError(authError.message);
          return;
        }
        if (!authData.user) return;
        setUserId(authData.user.id);

        const { data, error: membershipError } = await client
          .from("organization_memberships")
          .select(
            "organization_id, organization:organizations(name), role:roles(is_founder, role_permissions(permissions(key)))",
          )
          .eq("user_id", authData.user.id)
          .eq("status", "active");

        if (!active) return;
        if (membershipError) {
          setError(membershipError.message);
          return;
        }

        const memberships = (data ?? []) as unknown as MembershipRecord[];
        const nextOrganizations = memberships.flatMap((membership) => {
          const organization = Array.isArray(membership.organization)
            ? membership.organization[0]
            : membership.organization;
          if (!organization) return [];

          const role = membership.role;
          const permissions =
            role?.role_permissions.flatMap(({ permissions: permission }) => {
              if (!permission) return [];
              return Array.isArray(permission)
                ? permission.map((entry) => entry.key)
                : [permission.key];
            }) ?? [];

          return [
            {
              id: membership.organization_id,
              name: organization.name,
              isFounder: role?.is_founder ?? false,
              permissions,
            },
          ];
        });

        setOrganizations(nextOrganizations);
        setOrganizationId((current) =>
          nextOrganizations.some((organization) => organization.id === current)
            ? current
            : (nextOrganizations[0]?.id ?? ""),
        );
      } catch (workspaceError) {
        if (active) {
          setError(
            workspaceError instanceof Error
              ? workspaceError.message
              : "Could not connect to Supabase.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadWorkspace();
    return () => {
      active = false;
    };
  }, [client, requestNumber]);

  return useMemo(
    () => ({
      client,
      userId,
      organizations,
      organizationId,
      setOrganizationId,
      loading,
      error,
      setError,
      refresh,
    }),
    [client, userId, organizations, organizationId, loading, error, refresh],
  );
}
