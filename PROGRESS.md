# Project progress

> Recovery file. If the session is interrupted, read this first, then
> `README.md` and the goal currently marked in progress.

## Current phase

Phase 0 complete. Goals 1–6 complete. **Stopped and waiting for `NEXT` before
starting Goal 7.**

## Completed goals

| # | Goal | Status |
|---|------|--------|
| 0 | Project inspection and environment setup | Done |
| 1 | Accounts and roles | Done — 17 tests, UI verified |
| 2 | Classes | Done — 11 tests, UI verified, archive preserves sessions/bookings |
| 3 | Sessions inside classes | Done — 15 tests, UI verified, conflict detection and class detail |
| 4 | Booking lifecycle and business rules | Done — 18 tests, UI verified, atomic capacity and FIFO promotion |
| 5 | Co-instructors | Done — 8 tests, UI verified, staff assignment and instructor timetable |
| 6 | Finding bookings | Done — 13 tests, UI verified, server-side search/filter/sort/pagination |

## Pending goals

| # | Goal | Status |
|---|------|--------|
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
- Classes: list active/archived/all, create, view, edit, archive, restore.
- Rooms: staff list and create.
- Sessions: schedule/edit/delete with date, start time, room, primary
  instructor, duration and capacity; class defaults with per-session overrides;
  room/instructor conflict detection; archived-class and booking-history guards.
- Members: staff list, create, edit, expiry status; unique normalised emails.
- Bookings: Booked vs Waitlisted by atomic capacity, expiry rejection, duplicate
  protection, FIFO promotion on cancellation, attendance settlement after the
  start, append-only events.
- Co-instructors: staff add/remove any number of instructors per session;
  primary instructor excluded; duplicates and non-instructors rejected. Session
  responses include the co-instructor list.
- Instructor timetable at `/my-sessions`: one list of every session where the
  signed-in instructor is primary or co-instructor, with Upcoming/Past/All
  filters, teaching role and seat counts. Scoped from the token on the server.
- Booking search at `/bookings` for staff and instructors: server-side text
  search over member name/email, class/session/status filters, sorting by booked
  time/status/session, page-size choice and pagination with totals. Instructors
  see only bookings on sessions they lead or co-teach, including scoped filter
  options. Read-only for instructors; staff can jump to the class screen.
- Seeded demo users, five classes, three rooms, 11 upcoming sessions plus a
  recent past session, six members (one expired), bookings across several
  classes and statuses (BOOKED, CANCELLED, ATTENDED, NO_SHOW), four demo
  bookings on the first session, and two co-taught sessions.

## Files created/modified

### Goal 6 additions
- Server
  - `server/src/validation/booking.js` (full search/filter/sort/page schema)
  - `server/src/services/booking.service.js` (`listBookings`, scoped
    `listBookingOptions`, viewer scope, ordering, case-insensitive search)
  - `server/src/controllers/booking.controller.js` (`index` result shape,
    `options`)
  - `server/src/routes/booking.routes.js` (read access for both roles, staff
    guard on mutations)
  - `server/src/services/session.service.js` (formatting cleanup)
  - `server/prisma/seed.js` (varied bookings, settled past session,
    idempotent booking helper)
  - `server/tests/booking-search.test.js` (13 tests)
  - `server/tests/bookings.test.js` (updated Goal 6 contract: optional filters
    and instructor read access)
- Client
  - `client/src/api/bookings.js` (`searchBookings`, `fetchBookingOptions`)
  - `client/src/pages/BookingsPage.jsx`
  - `client/src/pages/MySessionsPage.jsx` (`View bookings` link per session)
  - `client/src/pages/DashboardPage.jsx` (instructor booking search copy)
  - `client/src/App.jsx`, `client/src/navigation.js` (shared `/bookings` route
    and nav item)
- Docs
  - `docs/architecture.md`, `docs/schema.md`, `docs/plan.md`,
    `docs/decisions.md` (Decisions 16 and 17), `docs/ai-prompts.md`
  - `PROGRESS.md`, `SUBMISSION.md`

### Goals 1–5 and earlier
See the previous revisions in git. Highlights: full Prisma schema, auth/user
services and tests, React shell, class management, rooms/sessions, bookings,
co-instructors and docs.

## Database

- SQLite `server/prisma/dev.db`; test DB `server/prisma/test.db` reset per run.
- Tables: `User`, `Room`, `Class`, `Session`, `SessionInstructor`, `Member`,
  `Booking`, `BookingEvent`, `MembershipAlertDismissal`.
- Seeded: staff@studio.test, instructor@studio.test, priya@studio.test,
  diego@studio.test; classes Morning Ballet, Power Pilates, Contemporary Flow,
  Sunrise Yoga, Kids Hip Hop; rooms Studio A/B/C; 11 upcoming sessions plus a
  past Morning Ballet; six members; bookings across Morning Ballet, Power
  Pilates, Sunrise Yoga and Contemporary Flow with BOOKED, CANCELLED, ATTENDED
  and NO_SHOW rows; Priya and Diego co-teach two sessions.
- No schema migration was needed in Goals 5 or 6. Search uses the indexes added
  in Phase 0: `Booking(sessionId, status)`, `Booking(bookedAt)`,
  `Member(email)` and the session relations.
- Browser tests have added local-only data: `Test Booker`, `Jordan Blake`,
  extra sessions on 7/20 Dec and earlier. These are not seed records.

## Tests executed and results

| Command / check | Result |
|-----------------|--------|
| `npm --prefix server test` | 7 files, **82 tests passed** (auth 10, authorization 7, classes 11, sessions 15, bookings 18, co-instructors 8, booking-search 13) |
| `npm --prefix client run build` | Production build succeeded |
| `npm --prefix server run seed` (twice) | First run created 8 missing bookings; rerun created 0; past session and statuses present once |
| Browser (instructor): `/bookings` | 5 matches, only the co-taught Morning Ballet; scoped class/session options; no Open class link |
| Browser (instructor): search "priya" | 1 match and the correct row |
| Browser (instructor): session filter for an unbooked session | 0 matches with empty state; Clear filters restores 5 |
| Browser (instructor): `/my-sessions` → View bookings | Opens `/bookings?sessionId=…`, preselects the session, shows its 5 bookings |
| Browser (staff): `/bookings` | 21 matches after seeded and browser-test data, six class options, Open class links, no console errors |
| Browser (staff): search "Test Booker" | 2 matches (one booked, one cancelled) |
| Browser (staff): class Power Pilates | 0 matches and empty state; Clear filters restores the list |
| Browser (staff): status Booked | 7 matches at that point |
| Browser (staff): sort session soonest | First row becomes the 07 Dec session |
| Browser (staff): pagination at 10 rows/page | Page 1 of 3, Showing 1–10 of 21; Next → 11–20; Next → 21–21 with Next disabled and Previous enabled |
| Browser console during Goal 6 flows | No application errors (the only 403 was an explicit test fetch to staff-only `/api/classes`) |

## Known issues / notes

- JWT in `localStorage` and stateless logout remain documented trade-offs.
- Booking search uses `contains` (leading wildcard), so it does not use a normal
  name index; a single studio's data volume is small. PostgreSQL case-insensitive
  matching depends on `DATABASE_PROVIDER=postgresql` (Decision 17).
- Status sort is alphabetical rather than a custom business order (Decision 16).
- An instructor asking for a session they do not teach gets an empty page rather
  than `404`, so the API does not confirm the session exists.
- Conflict detection considers the primary instructor only, not co-instructors
  (Decision 15).
- Overlap detection is check-then-write inside a transaction (Decision 11).
- Bookings can be created for a session that has already started; stale waitlist
  rows are not auto-expired (Decision 13).
- Studio timezone is effectively UTC and DST is not modelled (Decision 10).
- Rooms cannot be archived or renamed from the UI yet.
- The dashboard is still a placeholder until Goal 8.
- PostgreSQL deployment is prepared but not exercised yet.
- Browser accessibility snapshots are truncated in this environment; DOM
  inspection + screenshots are used. Not an app bug.

## Next action

Wait for `NEXT`. Then implement **Goal 7: recurring schedule generation and
attendance CSV** only — staff choose a class, instructor, room, start time and
weekly pattern across a date range, the result reports created and skipped
sessions with conflict reasons, and a session's attendance can be exported as a
CSV. Include tests, UI, docs, seed updates if useful, and commit.
