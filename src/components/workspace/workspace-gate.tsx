"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type {
  WorkspaceAccess,
  WorkspaceState,
} from "@/lib/supabase/use-workspace";
import { Button } from "@/components/ui/button";

export function WorkspaceGate({
  state,
  title,
  description,
  children,
}: {
  state: WorkspaceState;
  title: string;
  description: string;
  children: (access: WorkspaceAccess) => ReactNode;
}) {
  const router = useRouter();
  const organization = state.organizations.find(
    (item) => item.id === state.organizationId,
  );

  if (state.loading) {
    return (
      <p
        className="text-muted-foreground mx-auto max-w-7xl py-10 text-sm"
        role="status"
      >
        Connecting to your workspace…
      </p>
    );
  }

  if (!state.client) {
    return (
      <WorkspaceNotice
        title="Supabase is not configured"
        body="Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local, then restart the app."
      />
    );
  }

  if (state.error) {
    return (
      <WorkspaceNotice
        title="Could not load your workspace"
        body={state.error}
        action={
          <Button onClick={state.refresh} variant="outline">
            Try again
          </Button>
        }
      />
    );
  }

  if (!state.userId) {
    return (
      <WorkspaceNotice
        title="Sign in to manage operations"
        body="Fleet and rider records are available only to signed-in organization members."
        action={<Button onClick={() => router.push("/login")}>Sign in</Button>}
      />
    );
  }

  if (!organization) {
    return (
      <WorkspaceNotice
        title="No active organization membership"
        body="Create your founder identity and complete the one-time organization bootstrap in Supabase before using fleet and rider management."
      />
    );
  }

  async function signOut() {
    try {
      const { error } = await state.client!.auth.signOut();
      if (error) {
        state.setError(error.message);
        return;
      }
      router.replace("/login");
    } catch (signOutError) {
      state.setError(
        signOutError instanceof Error
          ? signOutError.message
          : "Could not sign out.",
      );
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="text-muted-foreground mt-2 max-w-2xl text-sm">
            {description}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {state.organizations.length > 1 && (
            <label className="sr-only" htmlFor="active-organization">
              Active organization
            </label>
          )}
          {state.organizations.length > 1 && (
            <select
              id="active-organization"
              className="border-input bg-background h-9 max-w-56 rounded-md border px-3 text-sm"
              value={organization.id}
              onChange={(event) => state.setOrganizationId(event.target.value)}
            >
              {state.organizations.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
          <span className="text-muted-foreground hidden text-sm sm:inline">
            {organization.name}
          </span>
          <Button variant="outline" size="sm" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>
      {children({
        client: state.client,
        userId: state.userId,
        organization,
      })}
    </div>
  );
}

function WorkspaceNotice({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <section className="mx-auto max-w-7xl rounded-2xl border border-dashed bg-white p-8 sm:p-10">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-muted-foreground mt-2 max-w-xl text-sm">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </section>
  );
}
