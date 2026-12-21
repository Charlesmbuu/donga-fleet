"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

type Stakeholder = {
  id: string;
  organization_id: string;
  name: string;
  email: string | null;
  phone: string | null;
};

type Agreement = {
  id: string;
  title: string;
  terms: string | null;
  status: string;
  effective_date: string;
  expiry_date: string | null;
  arrangement_type: string | null;
  payment_frequency: string | null;
  payment_amount: number | null;
  currency: string | null;
  share_percentage: number | null;
  share_basis: string | null;
  document_path: string | null;
};

type Asset = {
  motorcycle_id: string;
  registration_number: string;
  make: string | null;
  model: string | null;
  ownership_percentage: number;
  effective_from: string;
  effective_to: string | null;
  status: string;
};

type StatementRow = {
  transaction_id: string;
  occurred_at: string;
  posted_date: string;
  description: string | null;
  type: string;
  financial_kind: string | null;
  amount: number;
  currency: string;
  payment_method: string | null;
};

type RequestRow = {
  id: string;
  request_type: string;
  status: string;
  created_at: string;
  review_note: string | null;
};

function csvCell(value: string | number | null) {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && /^\s*[=+\-@]/.test(value)) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}

export function StakeholderPortal() {
  const [client] = useState(() => createBrowserSupabaseClient());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [stakeholder, setStakeholder] = useState<Stakeholder | null>(null);
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [statement, setStatement] = useState<StatementRow[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);

  const load = useCallback(async () => {
    if (!client) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data: authData, error: authError } = await client.auth.getUser();
      if (authError && authError.name !== "AuthSessionMissingError") {
        setError(authError.message);
        return;
      }
      if (!authData.user) {
        setSignedIn(false);
        return;
      }
      setSignedIn(true);

      const { data: stakeholders, error: stakeholderError } = await client
        .from("stakeholders")
        .select("id,organization_id,name,email,phone")
        .eq("portal_user_id", authData.user.id);
      if (stakeholderError) {
        setError(stakeholderError.message);
        return;
      }
      if (!stakeholders?.length) {
        setStakeholder(null);
        return;
      }
      if (stakeholders.length !== 1) {
        setError(
          "This login is linked to multiple stakeholder records. Ask the founder to correct the account link.",
        );
        return;
      }
      const linked = stakeholders[0] as Stakeholder;
      setStakeholder(linked);

      const [agreementResult, assetResult, statementResult, requestResult] =
        await Promise.all([
          client
            .from("stakeholder_agreements")
            .select(
              "id,title,terms,status,effective_date,expiry_date,arrangement_type,payment_frequency,payment_amount,currency,share_percentage,share_basis,document_path",
            )
            .eq("organization_id", linked.organization_id)
            .eq("stakeholder_id", linked.id)
            .order("effective_date", { ascending: false }),
          client
            .from("stakeholder_owned_assets")
            .select(
              "motorcycle_id,registration_number,make,model,ownership_percentage,effective_from,effective_to,status",
            )
            .eq("stakeholder_id", linked.id)
            .order("effective_from", { ascending: false }),
          client
            .from("stakeholder_financial_statement")
            .select(
              "transaction_id,occurred_at,posted_date,description,type,financial_kind,amount,currency,payment_method",
            )
            .eq("stakeholder_id", linked.id)
            .order("posted_date", { ascending: false }),
          client
            .from("stakeholder_governance_requests")
            .select("id,request_type,status,created_at,review_note")
            .eq("organization_id", linked.organization_id)
            .eq("stakeholder_id", linked.id)
            .order("created_at", { ascending: false }),
        ]);
      const resultError =
        agreementResult.error ??
        assetResult.error ??
        statementResult.error ??
        requestResult.error;
      if (resultError) {
        setError(resultError.message);
        return;
      }
      setAgreements((agreementResult.data ?? []) as Agreement[]);
      setAssets((assetResult.data ?? []) as Asset[]);
      setStatement((statementResult.data ?? []) as StatementRow[]);
      setRequests((requestResult.data ?? []) as RequestRow[]);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load stakeholder records.",
      );
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  async function signOut() {
    if (!client) return;
    const { error: signOutError } = await client.auth.signOut();
    if (signOutError) {
      setError(signOutError.message);
      return;
    }
    setSignedIn(false);
    setStakeholder(null);
  }

  function downloadStatement() {
    const rows = [
      [
        "Posted date",
        "Description",
        "Type",
        "Category",
        "Amount",
        "Currency",
        "Payment method",
      ],
      ...statement.map((row) => [
        row.posted_date,
        row.description ?? "",
        row.type,
        row.financial_kind ?? "",
        row.amount,
        row.currency,
        row.payment_method ?? "",
      ]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "dongafleet-stakeholder-statement.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function openAgreementDocument(path: string) {
    if (!client) return;
    const preview = window.open("about:blank", "_blank");
    if (!preview) {
      setError("Allow pop-ups to open the private agreement document.");
      return;
    }
    preview.opener = null;
    const { data, error: signedUrlError } = await client.storage
      .from("organization-documents")
      .createSignedUrl(path, 300);
    if (signedUrlError) {
      preview.close();
      setError(signedUrlError.message);
      return;
    }
    preview.location.assign(data.signedUrl);
  }

  return (
    <main className="min-h-screen bg-[#f4f6f2]">
      <header className="flex items-center justify-between border-b bg-white px-4 py-4 sm:px-8">
        <Link href="/" className="font-semibold">
          DongaFleet stakeholder portal
        </Link>
        {signedIn && (
          <Button variant="outline" size="sm" onClick={() => void signOut()}>
            Sign out
          </Button>
        )}
      </header>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-8">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Your stakeholder records
          </h1>
          <p className="text-muted-foreground mt-2">
            Agreements, motorcycle ownership, governance decisions, and posted
            financial activity linked to your verified account.
          </p>
        </div>
        {!client ? (
          <Notice
            title="Supabase is not configured"
            text="Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY before using the stakeholder portal."
          />
        ) : loading ? (
          <p className="text-muted-foreground py-8" role="status">
            Loading your authorized records…
          </p>
        ) : error ? (
          <Notice title="Could not load stakeholder records" text={error} />
        ) : !signedIn ? (
          <Notice
            title="Sign in to continue"
            text="This portal is available only to an existing account verified and linked by the organization founder."
            action={
              <Link
                href="/login"
                className="bg-primary text-primary-foreground inline-flex h-8 items-center rounded-lg px-3 text-sm font-medium"
              >
                Sign in
              </Link>
            }
          />
        ) : !stakeholder ? (
          <Notice
            title="No stakeholder record linked"
            text="Your account is not linked to a stakeholder record. Contact the organization founder to verify your identity and arrange access."
          />
        ) : (
          <>
            <section className="rounded-2xl border bg-white p-5 sm:p-6">
              <h2 className="text-lg font-semibold">{stakeholder.name}</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                {[stakeholder.email, stakeholder.phone]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </section>
            <section className="rounded-2xl border bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    Posted financial statement
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Only posted transactions linked to your stakeholder record
                    are included.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={downloadStatement}
                  disabled={!statement.length}
                >
                  Download CSV
                </Button>
              </div>
              {statement.length === 0 ? (
                <p className="text-muted-foreground mt-4 text-sm">
                  No posted stakeholder transactions are available.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="text-muted-foreground border-b">
                        <th className="py-2 pr-3 font-medium">Posted</th>
                        <th className="py-2 pr-3 font-medium">Description</th>
                        <th className="py-2 pr-3 font-medium">Type</th>
                        <th className="py-2 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {statement.map((row) => (
                        <tr
                          key={row.transaction_id}
                          className="border-b last:border-0"
                        >
                          <td className="py-3 pr-3">{row.posted_date}</td>
                          <td className="py-3 pr-3">
                            {row.description ||
                              row.financial_kind ||
                              "Transaction"}
                          </td>
                          <td className="py-3 pr-3">{row.type}</td>
                          <td className="py-3 text-right tabular-nums">
                            {row.currency} {Number(row.amount).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section className="grid gap-6 lg:grid-cols-2">
              <RecordSection
                title="Agreements"
                empty="No approved agreements are linked to your account."
              >
                {agreements.map((agreement) => (
                  <article
                    key={agreement.id}
                    className="border-b py-3 last:border-0"
                  >
                    <div className="flex justify-between gap-3">
                      <h3 className="font-medium">{agreement.title}</h3>
                      <span className="text-xs">{agreement.status}</span>
                    </div>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {agreement.arrangement_type ?? "Arrangement"} · effective{" "}
                      {agreement.effective_date}
                      {agreement.expiry_date
                        ? ` · expires ${agreement.expiry_date}`
                        : ""}
                    </p>
                    {agreement.terms && (
                      <p className="mt-2 text-sm whitespace-pre-wrap">
                        {agreement.terms}
                      </p>
                    )}
                    {agreement.payment_amount != null && (
                      <p className="mt-2 text-sm">
                        {agreement.currency} {agreement.payment_amount} ·{" "}
                        {agreement.payment_frequency ??
                          "frequency not specified"}
                      </p>
                    )}
                    {agreement.share_percentage != null && (
                      <p className="mt-1 text-sm">
                        {agreement.share_percentage}% of {agreement.share_basis}
                      </p>
                    )}
                    {agreement.document_path && (
                      <Button
                        className="mt-3"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const path = agreement.document_path;
                          if (path) void openAgreementDocument(path);
                        }}
                      >
                        Open signed agreement
                      </Button>
                    )}
                  </article>
                ))}
              </RecordSection>
              <RecordSection
                title="Motorcycle ownership"
                empty="No motorcycle ownership records are linked to your account."
              >
                {assets.map((asset) => (
                  <article
                    key={`${asset.motorcycle_id}-${asset.effective_from}`}
                    className="border-b py-3 last:border-0"
                  >
                    <h3 className="font-medium">
                      {asset.registration_number} {asset.make ?? ""}{" "}
                      {asset.model ?? ""}
                    </h3>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {asset.ownership_percentage}% · {asset.status} · from{" "}
                      {asset.effective_from}
                      {asset.effective_to ? ` to ${asset.effective_to}` : ""}
                    </p>
                  </article>
                ))}
              </RecordSection>
            </section>
            <RecordSection
              title="Governance request history"
              empty="No governance requests are linked to your account."
            >
              {requests.map((request) => (
                <article
                  key={request.id}
                  className="border-b py-3 last:border-0"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <h3 className="font-medium">
                      {request.request_type.replaceAll("_", " ")}
                    </h3>
                    <span className="text-xs">{request.status}</span>
                  </div>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {new Date(request.created_at).toLocaleDateString()}
                  </p>
                  {request.review_note && (
                    <p className="mt-2 text-sm">{request.review_note}</p>
                  )}
                </article>
              ))}
            </RecordSection>
          </>
        )}
      </div>
    </main>
  );
}

function RecordSection({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: React.ReactNode;
}) {
  const hasChildren = Array.isArray(children)
    ? children.length > 0
    : Boolean(children);
  return (
    <section className="rounded-2xl border bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {hasChildren ? (
        <div className="mt-2">{children}</div>
      ) : (
        <p className="text-muted-foreground mt-3 text-sm">{empty}</p>
      )}
    </section>
  );
}

function Notice({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-dashed bg-white p-6">
      <h2 className="font-semibold">{title}</h2>
      <p className="text-muted-foreground mt-2 text-sm">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </section>
  );
}
