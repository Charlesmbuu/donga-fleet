# Decisions

## Database authorization

PostgreSQL RLS is the authoritative authorization layer. Application route and server checks are additional user experience controls and must not replace RLS.

## Founder approval

Financial approval is handled through a founder-only database RPC. Approved, posted, and void transactions are immutable.

## Financial history

Financial transactions cannot be deleted. Sensitive data mutations are written to audit logs by database triggers.

## Supabase service status

No hosted database or authentication integration is considered verified until migrations and policy tests run against an actual configured Supabase project.

## Fleet and rider history

Motorcycles and riders use soft-archive status changes; assignment, maintenance,
compliance, attendance, incident, and financial history is retained. Rider
reassignment is performed atomically in PostgreSQL. Odometer updates cannot
decrease, and overlapping legal ownership shares for a motorcycle cannot exceed
100 percent. Rider statement totals include posted transactions only.
