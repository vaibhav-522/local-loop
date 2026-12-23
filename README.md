# Ticket Booking

A full-stack **local event discovery and ticket-booking** prototype with simulated payments and three roles (CUSTOMER / ORGANIZER / ADMIN).

> **Prototype notice:** Payments are **simulated**. No real card data is collected, no real money is charged, and no emails are actually sent. Branding ("Ticket Booking") and all fees/policies live in `PlatformSetting` so they can be swapped without code changes.

---

## Table of contents

1. [What it does](#1-what-it-does)
2. [Feature map](#2-feature-map)
3. [Tech stack](#3-tech-stack)
4. [Architecture](#4-architecture)
5. [Prerequisites](#5-prerequisites)
6. [Quick start](#6-quick-start)
7. [Environment variables](#7-environment-variables)
8. [Database & migrations](#8-database--migrations)
9. [Seed data & demo accounts](#9-seed-data--demo-accounts)
10. [NPM scripts](#10-npm-scripts)
11. [Route map](#11-route-map)
12. [Roles & authorization](#12-roles--authorization)
13. [Money & pricing](#13-money--pricing)
14. [Booking flow & inventory](#14-booking-flow--inventory)
15. [Simulated payments](#15-simulated-payments)
16. [Tickets, QR & check-in](#16-tickets-qr--check-in)
17. [Organizer workflow](#17-organizer-workflow)
18. [Admin workflow](#18-admin-workflow)
19. [Testing](#19-testing)
20. [Deployment, limitations & troubleshooting](#20-deployment-limitations--troubleshooting)

---

## 1. What it does

LocalLoop lets people **discover local events** (by category, city, date, price, keyword), **book tickets** through a transparent checkout with server-computed pricing, receive **QR-coded digital tickets**, and lets organizers **manage events and check attendees in**. Admins moderate events, manage users/categories/settings, view an audit log, and export bookings to CSV.

Everything runs in one Next.js application — no separate backend, no microservices, no Redux.

---

## 2. Feature map

| Area | Capabilities |
|---|---|
| Discovery | Homepage carousel, event listing with filters (q/category/city/date/price/sort), event detail, category & city pages, search, related events |
| Accounts | Register, login, logout, forgot-password (simulated email), reset-password, profile edit |
| Booking | Ticket multi-select with min/max, attendee details, server-side price breakdown, 15-minute inventory hold, idempotent retries |
| Payments | Three deterministic test outcomes (success / failure / cancellation), no card fields anywhere |
| Tickets | One `Ticket` row per attendee, opaque code, QR image, printable ticket page, cancellation with simulated refund |
| Organizer | Create/edit events, ticket types, submit for review, view bookings, exactly-once check-in |
| Admin | Moderation queue, user role/status management, categories, platform settings, analytics, audit log, CSV export |

---

## 3. Tech stack

| Layer | Choice | Version |
|---|---|---|
| Framework | Next.js App Router + React | 16.4.6 / 19.3.1 |
| Language | TypeScript (strict) | 5.9.3 |
| Styling | Tailwind CSS v4 (CSS-first `@theme`) + shadcn/ui (Radix + CVA) | 4.3.5 |
| Database | PostgreSQL | 17 |
| ORM | Prisma (with `pg` driver adapter) | 7.10.1 |
| Auth | better-auth (credentials + Prisma adapter) | 1.7.28 |
| Validation | Zod + React Hook Form | 4.6.7 / 7.92.0 |
| Icons / QR / charts | lucide-react, qrcode, recharts | — |
| Tests | Vitest (unit/integration), Playwright (e2e) | 5.1.2 / 1.65.1 |

Server Components are the default; `'use client'` is used only for forms, selectors and interactive tables.

---

## 4. Architecture

```
prisma/            schema.prisma, migration, repeatable seed
src/app/           App Router routes (route groups: (public), (auth), (customer))
   (public)/       discovery + checkout pages
   (auth)/         login, register, forgot/reset password
   (customer)/     profile, my-bookings, tickets
   organizer/      organizer dashboard (server-guarded)
   admin/          admin dashboard (server-guarded)
   api/auth/[...all]/  better-auth handler
src/components/    ui/ (shadcn primitives), events/, booking/, organizer/, admin/, auth/
src/lib/           prisma, auth, permissions, money, dates, env, rate-limit, page-guards
src/modules/       bookings/ (pricing, reservation, payment, cancel, state-machine, inventory…)
                   events/, tickets/, admin/
src/schemas/       Zod schemas per domain
tests/             unit/, integration/, e2e/
```

Key invariants:

- **Money is integer minor units (paise)** everywhere — never floats (`src/lib/money.ts`).
- **All pricing is recomputed server-side** from stored ticket prices; the browser never sends amounts.
- **Inventory holds** are created inside Prisma interactive transactions with `SELECT … FOR UPDATE` row locks; idempotency keys make retries safe. Expired holds are swept inside `createBooking` (under the ticket-row locks) and by the standalone `npm run release:holds` entry point.
- **Auth on the server**: every mutation re-checks the session and role; page-level guards prevent RSC data leaks (see §12). `role`/`isActive` are declared `input: false` on better-auth additional fields and are **re-read from the database** in `getSessionUser()`; inactive accounts are treated as signed out.
- **Mutations are race-safe**: booking rows are locked with `SELECT … FOR UPDATE`, status transitions use conditional `updateMany` row counts, and idempotency replays are bound to the booking they were created for.

---

## 5. Prerequisites

- **Node.js ≥ 20** (tested on 24.x) and npm
- **PostgreSQL 17** running on `localhost:5432` (tested with the winget `PostgreSQL.PostgreSQL.17` package on Windows)

Create the database once:

```bash
createdb -U postgres localloop
# Windows: "C:\Program Files\PostgreSQL\17\bin\createdb.exe" -U postgres localloop
```

---

## 6. Quick start

```bash
git clone <your-repo-url> local-loop
cd local-loop
npm install
cp .env.example .env          # then edit values (see §7)
npx prisma generate
npx prisma migrate dev --name init   # or: npx prisma migrate deploy
npm run db:seed
npm run dev                   # http://localhost:3000
```

Verify:

```bash
npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run build
```

> `npm run test:integration` needs a reachable PostgreSQL (`DATABASE_URL` from `.env`);
> the unit suite runs offline.

---

## 7. Environment variables

Copy `.env.example` to `.env`. Values are validated at startup by `src/lib/env.ts` (fails fast with actionable errors).

| Variable | Example | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres:LocalLoopDev123@localhost:5432/localloop?schema=public` | PostgreSQL connection |
| `AUTH_SECRET` | 32+ char random hex | Signs session cookies — generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `APP_URL` | `http://localhost:3000` | Public origin for links/callbacks |
| `UPLOAD_DIR` | `public/uploads` | Local poster upload dir (development only) |
| `PAYMENT_MODE` | `simulation` | The **only** supported mode — rejects any other value |
| `DEFAULT_CURRENCY` | `INR` | ISO-4217 currency code |
| `TRUSTED_PROXY` | `0` | Set `1` behind a proxy that overwrites `X-Forwarded-For` / `X-Real-IP` |

**Never commit `.env`.** In production use a strong random `AUTH_SECRET` and a managed Postgres instance.

---

## 8. Database & migrations

The schema has **16 models** and **7 enums**: `User`, `Category`, `Event`, `EventImage`, `TicketType`, `Booking`, `BookingItem`, `Ticket`, `Payment`, `BookingStatusHistory`, `PlatformSetting`, `AuditLog`, plus better-auth's `Session`, `Account`, `Verification`.

```bash
npx prisma generate               # regenerate the typed client into src/generated/prisma
npx prisma migrate dev --name x   # create + apply a migration in dev
npx prisma migrate deploy         # apply migrations in production
npm run db:reset                  # wipe, migrate + reseed (destructive)
npm run db:studio                 # browse data
```

`Event.minPriceMinor` is a denormalized cheapest-active-ticket value maintained by `recomputeEventMinPrice()` after ticket changes so price sorting/filtering stays in PostgreSQL.

---

## 9. Seed data & demo accounts

`npm run db:seed` is **repeatable** (upserts by stable keys). It creates: 1 admin, 2 organizers, 5 customers, 9 categories, 23 events (20 published, including Pune & Mumbai), 41 ticket types, and sample bookings/tickets/payments.

All demo passwords are **`Password123!`** (development only):

| Role | Email |
|---|---|
| ADMIN | `admin@localloop.test` |
| ORGANIZER | `organizer@localloop.test` |
| ORGANIZER | `organizer2@localloop.test` |
| CUSTOMER | `customer1@localloop.test` … `customer5@localloop.test` |

Password-reset emails are **simulated**: in development the reset link is printed to the server console (`[auth] Password reset link for …`), so you can complete the flow without an SMTP server.

---

## 10. NPM scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start Next.js dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (flat config, Next.js rules) |
| `npm run test:unit` / `npm run test:integration` | Vitest — unit only / integration only |
| `npm test` / `npm run test:watch` | Vitest run / watch (unit + integration) |
| `npm run test:e2e` | Playwright (starts or reuses a dev server automatically) |
| `npm run db:generate` / `db:migrate` / `db:deploy` / `db:seed` / `db:reset` / `db:studio` | Prisma helpers |
| `npm run release:holds` | Release expired PENDING/AWAITING_PAYMENT inventory holds (`src/scripts/release-holds.ts`) — schedule for cron (e.g. every minute) in deployments |

---

## 11. Route map

**Public** — `/`, `/events`, `/events/[slug]`, `/categories`, `/categories/[slug]`, `/cities`, `/cities/[slug]`, `/search`, `/checkout/[eventSlug]`, `/checkout/success`, `/checkout/failed`.

**Auth (three role entrances)** — `/login` (customer/general — routes each role to its own dashboard), `/organizer/login` (organizer + admin), `/admin/login` (admin only), `/register`, `/forgot-password`, `/reset-password`. All three entrances share one credential store; the dashboard layout re-checks the role server-side on every request.

**Customer** (signed in) — `/profile`, `/my-bookings`, `/my-bookings/[reference]`, `/tickets/[ticketCode]`.

**Organizer** — `/organizer`, `/organizer/events`, `/organizer/events/new`, `/organizer/events/[id]`, `/organizer/check-in`, `/organizer/bookings`.

**Admin** — `/admin`, `/admin/moderation`, `/admin/users`, `/admin/categories`, `/admin/settings`, `/admin/audit`, `/admin/export` (CSV).

---

## 12. Roles & authorization

- Sessions are signed HTTP-only cookies from better-auth; roles are stored on the user and surfaced to the session.
- **Sign-in entrances:** `/login` for customers (it accepts any role and routes by it — customers to the public app, organizers to `/organizer`, admins to `/admin`), `/organizer/login` for organizers (and admins), and `/admin/login` for admins only. A sign-in that does not match the entrance's roles is rejected with an inline error and the freshly opened session is rolled back; the entrance check is UX, not authorization — the guards below remain the enforcement.
- `src/lib/permissions.ts` exposes `requireUser`, `requireRole`, `requireOwner` — every protected **mutation** calls them. `ADMIN` satisfies any role; `requireOwner` additionally checks resource ownership.
- **Page-level guards** (`src/lib/page-guards.ts`) are called at the top of every protected page before any data query. This is essential because Next.js renders layouts and pages **concurrently** — a redirect in a layout alone does not stop the page's data from being streamed. Dashboard data therefore never reaches unauthorized clients.

---

## 13. Money & pricing

Amounts are integer **paise**: `₹1,234.56` → `123456`. `formatMinor()` renders them; never use floats for storage or arithmetic.

Fees and tax come from `PlatformSetting` (loaded through `getBookingSettings()` with safe fallbacks):

```
subtotal = Σ(unitPrice × quantity)
fee      = flatPerTicket × quantity + round(subtotal × feePercent / 100)
taxable  = subtotal − discount + fee
tax      = round(taxable × taxPercent / 100)
total    = taxable + tax
```

Free orders (subtotal 0) skip fees and tax entirely. Discounts never exceed subtotal. The full breakdown is shown on checkout before payment.

---

## 14. Booking flow & inventory

1. **Select** ticket types/quantities on `/checkout/[eventSlug]`.
2. `startBookingAction` → `createBooking()` validates the event's sales window and every line (`checkTicketQuantity`: active, sales window, min/max, stock), **locks** the ticket rows with `FOR UPDATE`, recomputes the price, and creates a `PENDING` booking with `reservedCount` incremented and a 15-minute `expiresAt`.
3. **Pay** (simulated) → `confirmSimulatedPayment()` moves `PENDING → AWAITING_PAYMENT → CONFIRMED`, moves reserved units to `soldCount`, and issues one `Ticket` per attendee. The event must be `PUBLISHED` for a successful sale — cancelled/unpublished events can no longer take money (failure/cancellation outcomes still settle the hold, so customers can back out). Failure/cancellation releases the hold instead.
4. **Expiry**: `npm run release:holds` (or the hold helper) frees expired holds and marks bookings `EXPIRED`. When an event is cancelled/unpublished/rejected — or an organizer edits a live event back to review — `releaseHoldsForEvent` returns the outstanding holds.

Every transition is recorded in `BookingStatusHistory`. Idempotency keys on both booking and payment make retries return the original result rather than double-booking or double-issuing tickets.

---

## 15. Simulated payments

There is deliberately **no card number, CVV, or bank field anywhere**. On the payment step the user picks one of three test outcomes:

| Outcome | Booking | Inventory | Tickets | Payment row |
|---|---|---|---|---|
| Pay successfully | `CONFIRMED` | reserved → sold | issued | `SUCCEEDED` |
| Simulate failure | `FAILED` | hold released | none | `FAILED` |
| Cancel payment | `CANCELLED` | hold released | none | `CANCELLED` |

Cancellation of a confirmed booking (subject to the configured cutoff) cancels its tickets, returns sold inventory and marks the payment `REFUNDED`.

---

## 16. Tickets, QR & check-in

- Each attendee gets a `Ticket` with a crypto-random opaque `ticketCode`.
- The QR encodes **only** that code — never PII or payment data — and is validated server-side on every check-in.
- `/tickets/[ticketCode]` renders the QR, event details and attendee name (owner-only).
- Check-in uses a conditional `updateMany(... where status = 'ISSUED')` as a concurrency gate: exactly one concurrent request can check a ticket in; the rest receive `ALREADY_CHECKED_IN`. Organizer ownership is re-verified inside the transaction.

---

## 17. Organizer workflow

1. Create an event (starts as `DRAFT`), add ticket types (price, inventory, sales window, min/max).
2. Submit it for review → status `SUBMITTED`; an admin approves (→ `PUBLISHED`) or rejects (→ `REJECTED` with a reason).
3. Published events appear in public discovery and can be booked.
4. Use `/organizer/check-in` to scan/type ticket codes at the door; `/organizer/bookings` lists all orders for your events.

Ticket availability shown to buyers subtracts `soldCount + reservedCount` plus the current user's own active holds.

---

## 18. Admin workflow

- **Moderation** — approve/reject/unpublish submitted events (approve may also re-publish an event that was previously unpublished; rejection requires a reason). The status flip always happens **first**, then refunds, then hold release: an in-flight payment serializes against the flip via the event row lock, so a confirmation either lands before the decision (and is refunded) or is refused afterwards. Rejecting is refused outright while confirmed bookings exist — a previously-live event's attendees are only refunded by an explicit Cancel. Cancelling an event refunds confirmed bookings and releases outstanding holds; failed refunds are collected and can be retried via `retryEventRefundsAction`. Unpublishing releases outstanding holds too (they can never convert while the event is stopped).
- **Users** — change role or active status; a reason is mandatory and every change is audited.
- **Categories** — create/edit categories and activation state.
- **Settings** — edit branding and fee/tax/cutoff settings (numeric fields are stored as JSON numbers).
- **Analytics** — user/event/booking counts and simulated revenue.
- **Audit log** — all moderation, user, category and setting changes.
- **CSV export** — `/admin/export?from=…&to=…` downloads bookings with RFC-4180-style escaping; leading `=`, `+`, `-`, `@`, tab and CR are neutralized before quoting so spreadsheet formula injection is blocked, and invalid date ranges return a clean 400.

---

## 19. Testing

```bash
npm run test:unit        # Vitest — unit tests (money, pricing, state machine, inventory, permissions, schemas, dates/timezones, rate limit)
npm run test:integration # Vitest — DB-backed tests (booking, cancel, hold, payment, replay/currency, organizer authorization, moderation)
npm run dev               # not required: Playwright reuses it, or starts it itself
npm run test:e2e          # Playwright — 39 A–L specs × 2 projects (desktop + Pixel 7 mobile)
```

The **unit** Vitest suite runs offline (no DB required) and includes the date/timezone helpers (event-tz wall-clock → UTC conversion, DST boundaries, IANA zone validation). The **integration** Vitest suite (`tests/integration/**`) runs against the local PostgreSQL database and covers the security-critical and concurrency paths added with the fixes: booking/cancel ownership, hold expiry sweep, hold release for cancelled events, organizer create/edit/list permissions, payment idempotency + race behaviour plus the event-status payment guard and hold-back-out outcomes, idempotent replay scoping (same event/selections/owner only, live holds only, stored totals) with mixed-currency carts rejected, and moderation ordering guards (flip-then-refund, unpublish hold release, reject refusal with confirmed bookings). Both suites together pass (86 tests total).

The Playwright suite (`tests/e2e/`) runs against the seeded `localloop` PostgreSQL database and covers all twelve flows A–L: homepage/discovery, event detail, registration, login, password reset, successful checkout with fee breakdown, failed/cancelled payments, owner-only QR tickets, exactly-once organizer check-in, admin/role guards, and the three role login entrances (customer/organizer/admin). Both `chromium` and `mobile-chromium` projects pass (78 tests total).

Playwright uses the installed system Google Chrome (`channel: 'chrome'`) because this machine cannot reach the Playwright CDN to download bundled Chromium. `playwright.config.ts` starts/reuses the dev server, uses one worker (booking and check-in tests share seeded inventory), and restores any ticket state it consumes.

Rate limiting is enabled in production only: the e2e suite signs in through the real form many times from one IP, which would otherwise trip better-auth's built-in sign-in limits in development. Tests are only ever reported as passing when actually executed.

---

## 20. Deployment, limitations & troubleshooting

**Known limitations (prototype):**

- Payments are simulated by design; never point this code at a real payment gateway.
- Password-reset "email" is a console log in development; plug a real mailer into `emailAndPassword.sendResetPassword` for production.
- Rate limiting is enabled in production and held in an in-process Map — suitable for a single instance; use Redis/a gateway for multi-instance deployments.
- Local `UPLOAD_DIR` files do not persist on serverless hosting; use object storage in production.
- Event posters are generated as local SVGs by `scripts/generate-posters.mjs`.
- Brand "LocalLoop" is temporary and lives in `PlatformSetting`.
- **Guest checkouts** keep their booking in the DB with no `userId`; ticket retrieval for guest orders is not yet implemented (see `src/modules/tickets/*`).

**Security hardening implemented in this fix round:**

- Sign-up payload cannot set `role`/`isActive` (`input: false` on better-auth additional fields); guards re-read role **and** `isActive` from the database on every session resolution.
- Checkout ownership: cancel/confirm enforce booking ownership (owner or ADMIN) plus reference binding; cancellation of a confirmed booking returns inventory and refunds.
- Organizers create/edit via `requireRole(user, 'ORGANIZER')`; real ownership remains `requireOwner(user, <ownerId>)`. Organizers can no longer edit a live event (it returns to admin review).
- Admin moderation actions are state-rule-bounded (approve may come from `SUBMITTED`, `REJECTED` or `UNPUBLISHED`; unpublish/reject/cancel release outstanding holds); the decision flip always commits **before** refunds, admin event cancellation refunds confirmed bookings and releases outstanding holds (`releaseHoldsForEvent`, transactional per hold), and `REJECT` refuses to bulk-refund an event that has confirmed bookings.
- Payment confirmation refuses successful sales (`SUCCESS`) whose event is not `PUBLISHED`; cancelled/unpublished events can no longer take money, while failure/cancellation outcomes still settle the hold so customers can back out.
- Admin platform settings writes are allowlisted; poster/gallery/category image URLs are validated to `/images/…` or absolute `https://` URLs.

**Review round 3 hardening:**

- **Lock ordering is uniform everywhere** — payment, cancellation, checkout and *both* hold sweeps acquire `TicketType` rows (sorted) before the `Booking` row, eliminating the deadlock between a sweep and a payment on the same booking; the payment event-status guard reads `status` in the same `FOR SHARE` statement that takes the lock, so it can never act on a stale value.
- **Idempotent replay is scoped to one order** — same event, same selections, same owning user, and only while the hold is live; dead bookings (expired/cancelled/failed) return a clean 410, confirmed ones a distinct 409, and replays serve the **stored** fee/tax/total columns rather than re-pricing. Mixed-currency carts are rejected (`MIXED_CURRENCY`) and checkout prices each ticket type in its own currency.
- **Moderation cannot race a sale or wipe an event** — flip-first ordering, conditional status writes, `REJECT` refused while confirmed bookings exist, `UNPUBLISH` releases holds, and an organizer's stale save can no longer overwrite an admin's decision (`PUBLISHED`-conditional status write only).
- **Timezone handling** — event `timezone` must be a valid IANA zone (schema-checked), wall-clock → UTC conversion resolves the offset that applies to the *result* (DST-safe, two-pass), ticket sales windows are entered in the event's timezone like the event's own times, and future-start checks compare true instants.
- **Smaller guards** — CSV formula injection neutralized before quoting; login `next` param rejects backslashes and query/fragment payloads; a cancelled booking voids even `CHECKED_IN` tickets (attendance timestamps preserved), check-in refuses non-confirmed bookings, and the ticket page shows refunded tickets as invalid.

**Troubleshooting:**

| Symptom | Fix |
|---|---|
| `DATABASE_URL must point at PostgreSQL` | Copy `.env.example` → `.env`, use a `postgresql://` URL |
| Prisma client errors | `npx prisma generate` |
| Tables missing | `npx prisma migrate deploy` (or `migrate dev` locally) |
| Demo login 401 | Re-run `npm run db:seed` — credential accounts must have `accountId = user.id` |
| Build passes but a page throws | Check `npm run dev` console — RSC errors can still return HTTP 200 with an error digest |
| Responsive issue with city selector | The selector lives in the public header and persists the choice in the `ll_city` cookie |

**Production checklist:** strong `AUTH_SECRET`, managed Postgres, HTTPS, real mailer, shared rate limiter, object storage, and a real payment provider replacing the simulation module.
