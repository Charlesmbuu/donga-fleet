# DongaFleet

DongaFleet is an intelligent mobility and fleet investment platform. Its positioning is **Intelligent Mobility. Shared Prosperity.**

## Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- shadcn/ui
- Supabase client foundation
- Zod
- Recharts
- PWA manifest and service worker

## Local development

```powershell
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

Supabase configuration is not active until values are supplied in `.env.local`. Authentication and database integration are intentionally not claimed until the service is configured and tested.

## Quality workflow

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
- `/dashboard/fleet` — fleet workspace foundation
- `/dashboard/partners` — partner workspace foundation
- `/dashboard/transactions` — transaction workspace foundation
- `/dashboard/settings` — settings workspace foundation

## Data policy

Production dashboards do not contain invented financial or operational results. The utilization chart is development-only sample data and is clearly identified in the interface.
