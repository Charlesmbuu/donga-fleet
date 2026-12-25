# DongaFleet

DongaFleet is an intelligent mobility and fleet investment platform. Its positioning is **Intelligent Mobility. Shared Prosperity.**

## Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- shadcn/ui
- Supabase client foundation
- Supabase password sign-in and organization-scoped fleet/rider management
- Zod
- Recharts
- PWA manifest and service worker

## Local development

```powershell
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. To use the operations pages, configure Supabase,
apply all migrations, bootstrap a founder, and sign in at `/login`.

Supabase configuration is not active until values are supplied in `.env.local`.
Hosted migration and authorization tests must pass before production use.
Missions 06 and 07 include additional migrations and pgTAP policy tests;
execute them against a configured Supabase project before using the stakeholder
portal or public intake. Review `STAKEHOLDER_MODEL.md` and `INTEGRATIONS.md`
before linking accounts or publishing services. Mission 08 adds a
permission-scoped intelligence workspace; apply its migration and test the
database before relying on its reports. Review `BUSINESS_INTELLIGENCE.md` for
formula, privacy, and automation delivery limitations. Mission 09 adds
measured sustainability reporting; apply and test its migration and review
`SUSTAINABILITY_MODEL.md` before reporting environmental estimates.

Operational references: `FOUNDER_GUIDE.md`, `RIDER_GUIDE.md`,
`STAKEHOLDER_USER_GUIDE.md`, `FINANCIAL_MANAGEMENT_GUIDE.md`,
`PRODUCTION_DEPLOYMENT.md`, and `BACKUP_RECOVERY.md`. Read
`FINAL_TEST_REPORT.md` and `OUTSTANDING_LIMITATIONS.md` before real-data or
production use; production readiness has not been verified.

## Quality workflow

Next.js build output is isolated in `.next-build/` so production builds do not
conflict with OneDrive's synchronized `.next/` directory.

```powershell
npm run lint
npm run typecheck
npm run format:check
npm run build
npm run check
```

## Routes

- `/` — public landing page
- `/dashboard` — founder overview
- `/dashboard/fleet` — fleet records and operations
- `/dashboard/riders` — rider profiles and operations
- `/login` — Supabase email/password sign-in
- `/dashboard/partners` — stakeholder agreements and governance
- `/dashboard/growth` — customer, service, partnership, and recruitment management
- `/stakeholder` — identity-linked stakeholder portal
- `/dashboard/transactions` — transaction workspace foundation
- `/dashboard/intelligence` — live alerts, verified summaries, and deterministic business questions
- `/dashboard/sustainability` — measured energy, emissions estimates, downtime, and initiatives
- `/dashboard/settings` — settings workspace foundation

## Data policy

Production dashboards do not contain invented financial or operational results. The utilization chart is development-only sample data and is clearly identified in the interface. Fleet and rider pages use Supabase records and do not provide sample fallbacks.
