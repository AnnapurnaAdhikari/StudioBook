# Project progress

> Recovery file. If the session is interrupted, read this first, then
> `README.md` and the goal currently marked in progress.

## Current phase

Phase 0 complete. Goals 1–4 complete. **Stopped and waiting for `NEXT` before
starting Goal 5.**

## Completed goals

| # | Goal | Status |
|---|------|--------|
| 0 | Project inspection and environment setup | Done |
| 1 | Accounts and roles | Done — 17 tests, UI verified |
| 2 | Classes | Done — 11 tests, UI verified, archive preserves sessions/bookings |
| 3 | Sessions inside classes | Done — 15 tests, UI verified, conflict detection and class detail |
| 4 | Booking lifecycle and business rules | Done — 18 tests, UI verified, atomic capacity and FIFO promotion |

## Pending goals

| # | Goal | Status |
|---|------|--------|
| 5 | Co-instructors | Not started |
| 6 | Finding bookings (server-side search/filter/sort/pagination) | Not started |
| 7 | Recurring schedule generation + attendance CSV | Not started |
| 8 | Dashboard and analytics | Not started |
| 9 | Immutable booking history | Not started |
| 10 | Expiring membership alerts | Not started |
| — | Deployment and final submission | Not started |

## Stack and environment

- Node.js v26.13.1, npm 11.20.0, Git 2.52.0 (Windows).
- No local PostgreSQL and no running Docker daemon → SQLite for development.
- React 19 + Vite 6 + Tailwind CSS 4 + React Router 7 + Axios + lucide-react.
- Express 4 (ESM) + Prisma 6 + Zod + JWT + bcryptjs + Helmet + rate limiting.
- Test tooling: Vitest 3 + Supertest.
- Local URLs: API `http://localhost:4000`, web `http://localhost:5173`.

## Implemented functionality

- Email/password login, JWT auth, bcrypt hashing, logout, session restore,
  protected routes, server-side staff/instructor enforcement.
- Staff account creation and listing (Team & accounts).
- Class management: list active/archived/all, create, view, edit, archive,
  restore. Archive is a soft flag; sessions and bookings are untouched.
- Rooms: staff list and create (used by scheduling).
- Sessions: schedule/edit/delete with date, start time, room, primary
  instructor, duration and capacity. Defaults from the class, overridable per
  session. Room/instructor overlaps are rejected server-side; touching intervals
  are allowed. Archived classes reject new sessions, sessions with bookings
  cannot be deleted, and sessions cannot cross midnight.
- Class detail page at `/classes/:id` shows metadata, all sessions and a
  per-session **Bookings** action.
- Members: staff list, create, edit, expiry status; emails normalised and unique.
- Bookings: a member books directly into `BOOKED` while a seat is free, otherwise
  `WAITLISTED`. Expired memberships and duplicate active bookings are refused
  with readable `409`s. Capacity is reserved with a conditional atomic update.
  Cancelling a booked seat promotes the earliest waitlisted member in the same
  transaction. After the session start, booked seats settle to `ATTENDED` or
  `NO_SHOW`; every other move is refused. Each change writes a `BookingEvent`.
- Seeded demo users, five classes, three rooms, 11 sessions, six members
  (including one expired) and four demo bookings.

## Files created/modified

### Goal 4 additions
- Server
  - `server/src/validation/common.js` (shared date-only schema)
  - `server/src/validation/member.js`, `server/src/validation/booking.js`
  - `server/src/services/member.service.js`, `server/src/services/booking.service.js`
  - `server/src/controllers/member.controller.js`, `server/src/controllers/booking.controller.js`
  - `server/src/routes/member.routes.js`, `server/src/routes/booking.routes.js`
  - `server/src/utils/prismaErrors.js`
  - `server/src/services/session.service.js` (booking counts + capacity floor)
  - `server/src/routes/index.js` (mount `/api/members`, `/api/bookings`)
  - `server/tests/bookings.test.js` (18 tests)
  - `server/prisma/seed.js` (members and demo bookings)
- Client
  - `client/src/api/members.js`, `client/src/api/bookings.js`
  - `client/src/lib/schedule.js`
  - `client/src/components/members/MemberFormModal.jsx`
  - `client/src/pages/MembersPage.jsx`
  - `client/src/components/bookings/SessionBookingsModal.jsx`
  - `client/src/pages/ClassDetailPage.jsx` (Bookings action + modal)
  - `client/src/App.jsx`, `client/src/navigation.js` (Members route/nav)
- Docs
  - `docs/architecture.md` (booking request path, module table)
  - `docs/schema.md` (membership validity, Goal 4 status)
  - `docs/plan.md` (actuals, risk update)
  - `docs/decisions.md` (Decision 2 status, Decisions 13–14)
  - `docs/ai-prompts.md` (Goal 4 section)
  - `PROGRESS.md`, `SUBMISSION.md`

### Goals 1–3 and earlier
See the previous revisions in git. Highlights: full Prisma schema, auth/user
services and tests, React shell, class management, rooms/sessions, class detail
and docs.

## Database

- SQLite `server/prisma/dev.db`; test DB `server/prisma/test.db` reset per run.
- Tables: `User`, `Room`, `Class`, `Session`, `SessionInstructor`, `Member`,
  `Booking`, `BookingEvent`, `MembershipAlertDismissal`.
- Seeded: staff@studio.test, instructor@studio.test, priya@studio.test,
  diego@studio.test; classes Morning Ballet, Power Pilates, Contemporary Flow,
  Sunrise Yoga, Kids Hip Hop; rooms Studio A/B/C; 11 sessions over the next
  seven days; six members; four bookings on the first upcoming session.
- No schema change was needed in Goal 4; `Member`, `Booking` and `BookingEvent`
  were created in Phase 0.
- Browser tests added a 20 Dec session (capacity 1) and a 7 Dec past session to
  the dev database, plus a `Test Booker` member. These are local dev data only,
  not seed records.

## Tests executed and results

| Command / check | Result |
|-----------------|--------|
| `npm --prefix server test` | 5 files, **61 tests passed** (auth 10, authorization 7, classes 11, sessions 15, bookings 18) |
| `npm --prefix client run build` | Production build succeeded |
| Browser: Members page lists six seeded members with Active/Expired badges | Passed |
| Browser: create `Test Booker` through the member modal | Passed |
| Browser: seeded session shows 4 / 12 and four Booked rows | Passed |
| Browser: book a member → 5 / 12 and a new Booked row | Passed |
| Browser: capacity-1 session → second member Waitlisted | Passed |
| Browser: cancel the booked seat → first member Cancelled, waitlisted member promoted to Booked, 1 / 1 | Passed |
| Browser: past session shows Attended / No-show actions instead of Cancel | Passed |
| Browser: settle one Attended and one No-show; counters update | Passed |
| Browser: expired member option disabled in the booking select | Passed |
| Browser console errors during member/booking flows | None |

## Known issues / notes

- JWT in `localStorage` and stateless logout remain documented trade-offs.
- Instructors cannot read classes, sessions, members or bookings yet (Decisions
  9, 12, 14); Goal 5 adds the instructor-scoped session list.
- Overlap detection is check-then-write inside a transaction; simultaneous
  scheduling requests could race. Documented in Decision 11 with the Postgres
  exclusion-constraint fix.
- Bookings can be created for a session whose start has passed (then settled
  immediately). The brief only defines settlement after the start, so this is
  allowed and covered by tests rather than hidden. A real product would reject
  past bookings and expire stale waitlist rows (Decision 13).
- Reducing a session's capacity below `bookedCount` is refused; a session with
  waitlisted members can still be expanded.
- Studio timezone is effectively UTC and DST is not modelled (Decision 10).
- Rooms cannot be archived or renamed from the UI yet.
- The dashboard is still a role/permissions placeholder until Goal 8.
- PostgreSQL deployment is prepared but not exercised yet.
- Browser accessibility snapshots are truncated in this environment; DOM
  inspection + screenshots are used. Not an app bug.

## Next action

Wait for `NEXT`. Then implement **Goal 5: co-instructors** only — add/remove
co-instructors (staff-only), prevent duplicate/invalid assignments, and give
every instructor one list of sessions where they are primary or co-instructor,
with the corresponding tests, UI, docs and commit.
