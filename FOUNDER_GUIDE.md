# Founder Administration Guide

## Current access model

The founder signs in with an existing Supabase Auth account at `/login`.
Organization membership and database permissions determine which records and
actions are available. Row Level Security is the authorization boundary; hiding
an application control is not a substitute for database policy.

## Initial setup

1. Use a dedicated development Supabase project for the first test.
2. Apply the repository migrations and create the founder Auth identity.
3. Follow **Bootstrap the first founder** in `DATABASE.md`, substituting the
   real Auth email, organization name, and unique lowercase slug.
4. Verify the membership query returns the expected organization, `Founder`
   role, and `active` status.
5. Configure the matching project URL and anon/publishable key in local
   `.env.local`, restart the app, and sign in at `/login`.
6. Verify that sign-out returns to the sign-in page and that a non-member
   cannot read organization records.

The bootstrap SQL is for initial setup only. Do not use SQL Editor membership
updates as routine production administration. The current app does not yet
provide an end-to-end member invitation and administration screen; use only a
reviewed, authenticated workflow for later member changes.

## Daily administration

- Use Fleet and Riders to maintain registered motorcycles, rider profiles,
  assignments, documents, compliance, servicing, attendance, and incidents.
- Use Daily Operations to review submitted rider reports, resolve
  discrepancies, and approve or return reports with a reason.
- Review financial records before posting them; posted journal records are
  designed to be immutable.
- Use Stakeholders to record only verified relationship roles and signed terms.
  Governance approval is distinct from a financial ledger posting.
- Use Growth to publish only services the business can deliver. Public intake
  still requires anti-abuse safeguards before broad promotion.
- Use Intelligence and Sustainability as operational reports only after their
  migrations and database policies have been verified.

## Controls and escalation

Do not infer ownership, payment arrangements, equity, emissions factors, or
financial targets. Keep signed agreements and supporting evidence in the
private document workflow. If an account has unexpected access, disable it in
Supabase Auth and review organization membership and audit history. Preserve
records; do not delete financial history to correct an error.

For unresolved database, migration, or access problems, stop real-data entry
and follow `PRODUCTION_DEPLOYMENT.md` and `BACKUP_RECOVERY.md`.
