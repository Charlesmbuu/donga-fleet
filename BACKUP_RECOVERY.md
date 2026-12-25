# Backup and Recovery Guide

## Current state

No DongaFleet backup schedule or successful restore has been verified. This is
a production blocker. Supabase backup availability, retention, point-in-time
recovery, and Storage backup behavior depend on the selected project plan and
must be confirmed in the Supabase project settings and applicable provider
documentation.

## Before production

1. Assign an accountable backup owner and recovery contact.
2. Confirm database backup frequency, retention, encryption, access controls,
   and point-in-time recovery availability for the selected Supabase plan.
3. Confirm how private Storage objects and their metadata are backed up; a
   PostgreSQL database backup alone does not establish that uploaded evidence
   can be restored.
4. Keep reviewed SQL migrations and application source in version control.
   Migrations are not backups of operational records.
5. Define approved recovery-point and recovery-time objectives with the
   business; do not invent them in the absence of an owner decision.
6. Restrict backup access and store recovery credentials in an approved secret
   manager, never in the browser or repository.

## Restore drill

1. Choose a recent provider backup and restore it into an isolated, access-
   restricted project. Do not overwrite production for a test.
2. Restore or separately verify private Storage objects and their associations.
3. Confirm schema/migration state, organization memberships, RLS behavior,
   audit history, financial journal balance, and representative operational
   records.
4. Run the database policy and business workflow tests against the restored
   project.
5. Record the backup timestamp, restore duration, failures, and corrective
   actions in the organization's controlled operations log.
6. Obtain business-owner approval before any production recovery. Preserve the
   original project until data integrity and access are verified.

## Incident handling

For suspected data loss or unauthorized access, restrict affected credentials,
preserve audit and provider logs, and notify the responsible operator. Avoid
destructive resets or ad hoc SQL repairs. Recover to an isolated project first
and obtain approval before switching application configuration.

Backup configuration and a restore drill remain unverified; do not represent
the application as production-ready until both are completed.
