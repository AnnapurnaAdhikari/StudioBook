# Plan

> Living document, updated after each milestone. This revision covers Phase 0,
> Goals 1–10, the live deployment and the public auth extension (registration
> and optional Google sign-in).

## Strategy

The brief is explicit that finishing fewer goals properly beats a broad but
shallow implementation. I therefore built the foundation and one complete
vertical slice before starting the next goal, keeping each goal shippable:

1. Schema first, once. All tables the ten goals need are created in Phase 0, so
   later work adds services and UI rather than repeated migrations. This is the
   one place where I deliberately worked ahead of the goal order.
2. Authentication and role enforcement next, because every later endpoint needs
   `requireAuth`/`requireRole` and every screen needs the authenticated shell.
3. Then the domain in dependency order: classes → sessions → bookings →
   co-instructors → search → recurring generation/CSV → dashboard → history →
   alerts.
4. Documentation and a meaningful commit at the end of each goal, not at the end
   of the project.

## Session breakdown and order

| Session | Scope | Why here |
|---------|-------|----------|
| 0 | Inspection, stack choice, scaffolding, schema, seed, app shell | Everything else depends on it |
| 1 | Accounts, roles, JWT, protected routes, RBAC tests, team screen | Security is a prerequisite for every feature |
| 2 | Classes CRUD, archive/restore | Sessions belong to classes |
| 3 | Rooms and sessions, class detail view | Bookings belong to sessions |
| 4 | Booking lifecycle, capacity concurrency, waitlist FIFO, settlement | Core business value; depends on sessions and members |
| 5 | Co-instructors and instructor-scoped views | Extends session access rules from Goal 4 |
| 6 | Server-side booking search, filters, sort, pagination | Needs bookings in volume |
| 7 | Recurring generation with overlap detection, attendance CSV | Scheduling convenience on top of sessions |
| 8 | Dashboard and analytics with dependency-free charts | Needs real bookings and attendance data |
| 9 | Immutable booking history and timeline UI | Wraps the booking operations built in Goals 4–6 |
| 10 | Membership expiry alerts and dismissal semantics | Depends on members and staff actions |
| Final | Deployment, seeded demo data, SUBMISSION.md | Live URL verified as both roles on Render |

## Estimates vs actuals

The assignment suggests a 12-hour budget. The user required completion by the
next day, so the plan is compressed and prioritises correctness of the core
booking rules over polish.

| Scope | Estimate | Actual | Notes |
|-------|----------|--------|-------|
| Phase 0 — setup and schema | 45–60 min | ~25 min (first scaffold file 23:33 to end of Goal 1 work) | Fewer moving parts than expected because SQLite removed the need to install/run Postgres |
| Goal 1 — auth and roles | 60–75 min | ~35 min including tests and docs | Included the frontend shell reused by all later goals |
| Goal 2 — classes | 45–60 min | ~30 min including tests, UI and docs | Service, routes, 11 tests, list/create/edit/archive/restore UI, seeded demo classes |
| Goal 3 — rooms and sessions | 60–75 min | ~35 min including tests, UI and docs | Two services, 15 tests, class detail and rooms screens, seeded week of sessions; conflict detection was the main design work |
| Goal 4 — bookings | 90–120 min | ~75 min including tests, UI and docs | Members and booking services, 18 tests including simultaneous booking, session-scoped booking modal, seeded members and demo bookings |
| Goal 5 — co-instructors | 60–75 min | ~45 min including tests, UI and docs | Junction service, scoped `/api/sessions/mine`, staff co-teach modal, instructor timetable, 8 tests and seeded co-taught sessions |
| Goal 6 — booking search | 60–75 min | ~50 min including tests, UI and docs | Server-side search/filter/sort/pagination, scoped options endpoint, studio-wide bookings page, 13 tests and varied seed bookings |
| Goal 7 — recurring generation and CSV | 60–90 min | ~50 min including tests, UI and docs | Weekday recurrence over a date range with per-date conflict reporting, idempotent duplicates, attendance CSV download, 11 tests and browser verification |
| Goal 8 — dashboard and analytics | 60–90 min | ~45 min including tests, UI, seed history and docs | One scoped analytics endpoint, four headline numbers, status/class breakdowns, an eight-week attendance chart, 6 tests, richer seed history and browser verification for both roles |
| Goal 9 — immutable booking history | 60–90 min | ~40 min including tests, UI, seed note and docs | Append-only timeline endpoint, scoped reads, staff-only notes, no edit/delete route, history modal on the booking page, 8 tests and browser verification |
| Goal 10 — membership expiry alerts | 45–60 min | ~35 min including tests, UI and docs | Staff-only alert list for expired and seven-day expiries, navigation count badge, date-keyed dismissal with stale-data protection, 8 tests and browser verification |
| Deployment preparation | 60–90 min | ~45 min including a real Postgres check and docs | Single-service production mode, SPA serving, Render Blueprint, `deploy:build`, local PostgreSQL 16 verification of schema/seed/search/alerts/booking writes |
| Deployment and auth extension | 60–90 min | ~55 min including Blueprint, live verification, registration, Google flow, 15 tests and docs | Blueprint applied and verified live; instructor registration, shared auth screens, optional Google OAuth, brand rename |

Actuals are measured from filesystem timestamps for this session, not recalled
after the fact.

## What I cut when short

Nothing has been cut yet. The known upfront cuts are the stretch ideas in the
brief; they are out of scope until all ten goals and deployment are done.

## Risks to watch

- Goal 4's concurrency risk is now covered: a conditional `bookedCount`
  increment makes overbooking impossible, and the test suite books ten members
  into three seats simultaneously. Remaining booking risks are edge cases
  (waitlist rows on past sessions, editing a session's capacity downward) and
  are handled or documented in Decisions 2 and 13.
- Schedule overlap checks are check-then-write; covered by Decision 11 and tested
  sequentially. A real concurrency spike would need a database exclusion
  constraint. Co-instructors are deliberately not part of overlap detection
  (Decision 15).
- Goal 9's "immutable" history is enforced in application code because the
  SQLite/Postgres portability choice rules out provider-specific triggers in the
  Prisma schema. The API exposes no event update/delete operation and no route
  accepts an event id; tests assert that every such attempt returns `404` and
  leaves the rows unchanged. A production deployment should additionally revoke
  UPDATE/DELETE grants from the application database role. This is documented
  rather than hidden.
- Booking search uses a leading-wildcard `contains`, which cannot use a normal
  B-tree index. A one-studio dataset is small enough; a PostgreSQL deployment
  could add a trigram index if needed. Case-insensitive matching needs the
  `DATABASE_PROVIDER=postgresql` branch documented in Decision 17.
- Recurring generation checks each candidate inside one transaction. The date
  range is capped at 366 days (at most 367 candidates) and the transaction
  timeout is raised to 30 seconds, which is comfortably within a studio-sized
  batch. A background job would be the next step if patterns spanned years.
- Attendance CSV is generated on demand and includes every booking, so a
  session with a very large booking history produces a proportionally larger
  response. A single studio session does not approach that scale.
- The dashboard runs several aggregate queries per request instead of caching a
  report. At one studio's volume this is cheap and always current; a much larger
  deployment would need a summary table or scheduled rollups and a wider
  covering index. The metric definitions (creation date vs current status,
  Monday-based weeks, distinct waitlisted members) are fixed in Decision 20 so
  the numbers cannot drift.
- Membership alerts are recomputed on every request from `Member.membershipExpiry`,
  so the list and badge are always current without a scheduler. The trade-off is
  that an open page does not update itself at midnight; the Refresh button and
  the next navigation reload it. A dismissal is shared across staff and tied to
  the exact expiry date, not to a staff member, which matches a single studio
  alert board. The unique key makes concurrent identical dismissals harmless, but
  the row records only the most recent actor. Extending an expiry to a date
  already inside the window restores the alert immediately, as required, because
  the key no longer matches. See Decision 24.
- Deployment on free tiers can sleep; this is noted in `SUBMISSION.md`.

## Deployment phase outcome

The deployment is complete and live at
**https://studiobook-bzjq.onrender.com**:

- Express serves the API and the built SPA from one origin in production.
- `render.yaml` defines a free web service plus free Render Postgres.
- `npm --prefix server run deploy:build` generates the PostgreSQL schema and
  client, pushes it, and seeds demo data.
- The Blueprint was applied from the public repository; Render built and reached
  **Live**, and the seeded app was checked as both roles on the public URL.
- Before applying it, the whole path was run against a disposable PostgreSQL 16
  container, not only reasoned about.

After deployment I added the requested public auth UX: StudioBook branding, an
instructor registration page, shared auth chrome, and optional Google sign-in.
Registration and Google flows are tested server-side; Google's live consent
screen stays configuration-gated until an OAuth client is added to the host.

Free-tier limits are recorded in `SUBMISSION.md`: the service sleeps when idle
and the free Postgres expires after 30 days.
