# DongaFleet Architecture

## Route structure

- `src/app/page.tsx` contains the public brand experience.
- `src/app/dashboard/layout.tsx` contains the application shell.
- `src/app/dashboard/*` contains founder workspace routes.

## Components

- `src/components/ui/*` contains shadcn/ui primitives.
- `src/components/app-nav.tsx` contains responsive application navigation.
- `src/components/dashboard-chart.tsx` is a client component for Recharts visualization.
- `src/components/pwa-register.tsx` registers the PWA service worker in production.

## Libraries

- `src/lib/supabase/client.ts` provides a guarded browser client and returns `null` when environment variables are absent.
- `src/lib/validations/founder.ts` contains initial Zod founder profile validation.

## Design system

Deep forest green is the primary brand color. Neutral warm surfaces support clear typography and financial/mobility UI patterns. Components use shadcn/ui CSS variables and semantic Tailwind utilities.
