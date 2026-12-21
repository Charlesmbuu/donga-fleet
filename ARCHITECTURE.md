# DongaFleet Architecture

## Route structure

- `src/app/page.tsx` contains the public brand experience.
- `src/app/dashboard/layout.tsx` contains the application shell.
- `src/app/dashboard/*` contains founder workspace routes.
- `src/app/login/page.tsx` contains sign-in for existing Supabase Auth users.
- `src/app/dashboard/fleet/page.tsx` and `src/app/dashboard/riders/page.tsx` expose live operations.

## Components

- `src/components/ui/*` contains shadcn/ui primitives.
- `src/components/app-nav.tsx` contains responsive application navigation.
- `src/components/fleet/*` and `src/components/riders/*` implement the fleet and rider workflows.
- `src/components/workspace/*` contains organization-aware access gating, sign-in, and shared form controls.
- `src/components/dashboard-chart.tsx` is a client component for Recharts visualization.
- `src/components/pwa-register.tsx` registers the PWA service worker in production.

## Libraries

- `src/lib/supabase/client.ts` provides a guarded browser client and returns `null` when environment variables are absent.
- `src/lib/supabase/use-workspace.ts` resolves the signed-in user's active organization and permission catalog.
- `src/lib/fleet/types.ts` contains the operational record types and strict database response helpers.
- `src/lib/validations/founder.ts` contains initial Zod founder profile validation.
- `src/lib/validations/fleet.ts` validates fleet, rider, attendance, and incident form input.

## Fleet and rider data

- Migration `202612210001_fleet_rider_management.sql` extends motorcycles with acquisition and odometer summary fields and adds compliance, maintenance, rider agreement, document, attendance, and incident records.
- `assign_motorcycle_to_rider`, `end_rider_assignment`, `record_motorcycle_odometer`, `archive_motorcycle`, and `archive_rider` are permission-checked database functions.
- Row-level security remains authoritative; UI permission checks only hide unavailable actions.
- Rider documents use the private `organization-documents` bucket under organization/rider paths.
- Fleet and rider changes use real Supabase queries. Empty results stay empty; errors are shown to the user.

## Design system

Deep forest green is the primary brand color. Neutral warm surfaces support clear typography and financial/mobility UI patterns. Components use shadcn/ui CSS variables and semantic Tailwind utilities.
