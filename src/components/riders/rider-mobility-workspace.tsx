"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type MobilityJob = {
  service_request_id: string;
  booking_reference: string;
  service_name: string;
  category: string;
  status: string;
  pickup_location: string;
  destination: string;
  request_details: string;
  motorcycle_registration: string | null;
  created_at: string;
  completed_at: string | null;
};

export function RiderMobilityWorkspace() {
  const [client] = useState(() => createBrowserSupabaseClient());
  const [user, setUser] = useState<User | null>(null);
  const [jobs, setJobs] = useState<MobilityJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyJob, setBusyJob] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    if (!client) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data: authData, error: authError } = await client.auth.getUser();
      if (authError) throw authError;
      setUser(authData.user);
      if (!authData.user) {
        setJobs([]);
        return;
      }
      const { data, error: jobsError } = await client.rpc(
        "get_my_mobility_bookings",
      );
      if (jobsError) throw jobsError;
      setJobs((data ?? []) as MobilityJob[]);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load assigned jobs.",
      );
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  async function perform(
    jobId: string,
    action: "accept" | "decline" | "start" | "complete",
  ) {
    if (!client) return;
    setBusyJob(jobId);
    setError(null);
    setNotice(null);
    try {
      const result =
        action === "accept" || action === "decline"
          ? await client.rpc("respond_to_mobility_booking", {
              p_service_request_id: jobId,
              p_accept: action === "accept",
            })
          : await client.rpc("update_my_mobility_booking", {
              p_service_request_id: jobId,
              p_status: action === "start" ? "in_progress" : "completed",
            });
      if (result.error) {
        setError(result.error.message);
        return;
      }
      setNotice("Job status updated.");
      await loadJobs();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "The job status could not be updated.",
      );
    } finally {
      setBusyJob(null);
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-5 py-10 sm:px-8 sm:py-16">
      <header>
        <Link href="/" className="text-sm underline underline-offset-4">
          DongaFleet
        </Link>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">
          Rider job board
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Assigned jobs only. Your DongaFleet account must be linked to an
          active rider profile.
        </p>
      </header>

      {!user && !loading && (
        <section className="rounded-2xl border border-dashed p-6">
          <h2 className="font-semibold">Sign in to view your jobs</h2>
          <p className="text-muted-foreground mt-2 text-sm">
            Rider access is restricted to the account linked by DongaFleet
            operations.
          </p>
          <Link className="mt-4 inline-block" href="/login">
            <Button>Sign in</Button>
          </Link>
        </section>
      )}

      {user && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-muted-foreground text-sm">
              Signed in as {user.email ?? "your rider account"}
            </p>
            <Button variant="outline" size="sm" onClick={() => void loadJobs()}>
              Refresh
            </Button>
          </div>
          {loading ? (
            <p className="text-muted-foreground py-8 text-sm" role="status">
              Loading assigned jobs…
            </p>
          ) : jobs.length === 0 ? (
            <p className="text-muted-foreground rounded-2xl border border-dashed p-6 text-sm">
              No active or previous assigned jobs are available for this rider
              account.
            </p>
          ) : (
            jobs.map((job) => (
              <article
                key={job.service_request_id}
                className="rounded-2xl border bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-muted-foreground text-xs">
                      {job.booking_reference}
                    </p>
                    <h2 className="mt-1 font-semibold">{job.service_name}</h2>
                  </div>
                  <span className="rounded-full border px-3 py-1 text-xs">
                    {job.status.replaceAll("_", " ")}
                  </span>
                </div>
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Pickup</dt>
                    <dd>{job.pickup_location}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Destination</dt>
                    <dd>{job.destination}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Motorcycle</dt>
                    <dd>{job.motorcycle_registration ?? "Not available"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Request details</dt>
                    <dd className="whitespace-pre-wrap">
                      {job.request_details}
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  {job.status === "assigned" && (
                    <>
                      <Button
                        disabled={busyJob === job.service_request_id}
                        onClick={() =>
                          void perform(job.service_request_id, "accept")
                        }
                      >
                        Accept job
                      </Button>
                      <Button
                        variant="outline"
                        disabled={busyJob === job.service_request_id}
                        onClick={() =>
                          void perform(job.service_request_id, "decline")
                        }
                      >
                        Decline
                      </Button>
                    </>
                  )}
                  {job.status === "accepted" && (
                    <Button
                      disabled={busyJob === job.service_request_id}
                      onClick={() =>
                        void perform(job.service_request_id, "start")
                      }
                    >
                      Start service
                    </Button>
                  )}
                  {job.status === "in_progress" && (
                    <Button
                      disabled={busyJob === job.service_request_id}
                      onClick={() =>
                        void perform(job.service_request_id, "complete")
                      }
                    >
                      Mark complete
                    </Button>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-sm" role="status">
          {notice}
        </p>
      )}
      {!client && (
        <p className="text-destructive text-sm" role="alert">
          Supabase is not configured. Rider jobs are unavailable.
        </p>
      )}
    </main>
  );
}
