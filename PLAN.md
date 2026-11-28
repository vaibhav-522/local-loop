# LocalLoop — Implementation Plan

Master spec: full-stack local event discovery + ticket booking platform (simulated payments).
Brand: **LocalLoop** (temporary; all branding/fees/settings stored in `PlatformSetting`, easy to swap).

## Stage plan (mirrors spec §25)

| Stage | Scope | Key deliverables |
|---|---|---|
| 1 | Repo, architecture, deps, env | Empty repo → runnable Next.js skeleton, `.env.example`, tool configs |
| 2 | DB + auth | Prisma schema (all 15+ models), migration, seed script, Auth.js-compatible session auth with 3 roles |
| 3 | Design system + public pages | Tokens, shadcn/ui components, homepage, /events, /events/[slug], categories, cities, search, auth pages |
| 4 | Organizer dashboard | CRUD events, ticket types, submit/approve workflow, ownership enforcement |
| 5 | Booking + checkout | Server-side pricing, transactional inventory reservation, idempotent simulated payments |
| 6 | Tickets + check-in | QR codes, printable tickets, cancellation/refunds, organizer check-in |
| 7 | Admin dashboard | Moderation queue, users, categories, settings/fees, analytics, audit log, CSV export |
| 8 | Hardening + tests | Zod everywhere, rate limits, unit + integration (Vitest) + Playwright e2e (A–K) |
| 9 | Ship | Production build, README (20 sections), final verification |

Every stage ends with: checks run → errors fixed → files summarized → verification reported → limitations noted.

## Architecture decisions

- **Next.js 16 App Router + React 19 + TypeScript 5.9 (strict)** — server components by default; client components only for interactivity (forms, checkout, tables).
- **Tailwind CSS 4** (CSS-first config) + **shadcn/ui** (Radix + CVA) → `src/components/ui/*`, `components.json`.
- **PostgreSQL 17** (winget install, service on :5432, db `localloop`) + **Prisma 7.10** (stable, not the v8 RC).
- **Auth:** maintained library, credentials (email+password, bcryptjs) + signed session cookie, server-side role checks in `lib/permissions.ts`. Route groups: `(public)`, `(auth)`, `(customer)`, plus `/organizer`, `/admin` guarded server-side. Hiding UI ≠ authorization — every mutation re-checks.
- **Money:** integer minor units (paise) everywhere, `lib/money.ts` — no floats.
- **Validation:** one Zod schema module per domain (`src/schemas/*`), used by both server actions and client forms (React Hook Form + resolver).
- **Booking flow:** Prisma interactive transactions + row locks (`FOR UPDATE`) on inventory, expiring holds, idempotency keys on checkout/payment-confirm, explicit state machine with `BookingStatusHistory`.
- **Payments:** `Payment.mode = SIMULATED`, deterministic test-outcome selector (success/fail/cancel), no card data ever collected.
- **Tickets:** per-attendee `Ticket` rows, `ticketCode` = crypto-random, QR = opaque code (qrcode lib), check-in endpoint marks exactly-once under concurrency.
- **Tests:** Vitest (unit: money/fees/qty/windows/state machine/permissions; integration: checkout/auth/inventory/cleanup), Playwright e2e A–K. Tests only reported as passing when actually run.
- **No** Redux, no microservices, no separate backend — Server Actions + thin route handlers.

## Repo layout

Follows spec §15 (`prisma/`, `public/images/`, `src/app`, `src/components`, `src/lib`, `src/modules`, `src/schemas`, `src/hooks`, `src/types`, `tests/{unit,integration,e2e}`).

## Environment

`.env.example`: `DATABASE_URL`, `AUTH_SECRET`, `APP_URL`, `UPLOAD_DIR`, `PAYMENT_MODE=simulation`, `DEFAULT_CURRENCY=INR`.
Validated at startup via Zod (`lib/env.ts`). Local Postgres: `postgres` superuser, password `LocalLoopDev123` (dev-only, winget service), db `localloop`.
