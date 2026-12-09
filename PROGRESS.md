# Project progress

> Recovery file. If the session is interrupted, read this first, then
> `README.md` and the goal currently marked in progress.

## Current phase

Phase 0 complete. Goals 1–9 complete. **Stopped and waiting for `NEXT` before
starting Goal 10.**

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
| 7 | Recurring generation and attendance CSV | Done — 11 tests, UI verified, per-date skip report and authenticated CSV download |
| 8 | Dashboard and analytics | Done — 6 tests, both roles browser-verified, scoped headline numbers, breakdowns and eight-week chart |
| 9 | Immutable booking history | Done — 8 tests, both roles browser-verified, append-only timeline, staff notes, no mutation route |

## Pending goals

| # | Goal | Status |
|---|------|--------|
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
- Recurring generation: staff choose a class, instructor, room, start time,
  weekdays and an inclusive date range; the server expands the pattern into
  sessions inside one transaction and returns a created/skipped report. Room and
  instructor clashes are reported per date with structured reasons; an existing
  class/date/time is reported as a duplicate so reruns are safe.
- Attendance CSV: staff download a session's complete booking list with member,
  email, final status, class/room/session details and booked/cancelled/settled
  timestamps. The file is generated on demand, quoted and formula-neutralised.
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
- Dashboard at `/` for both roles: sessions today, bookings created today,
  no-shows this week and distinct waitlisted members, plus bookings by status,
  bookings by class and an eight-week attendance chart. Every number comes from
  `GET /api/dashboard`; staff see the studio, instructors see only their own
  sessions. Stat cards and class rows deep-link into the filtered booking list.
- Booking history at `/bookings` → **History** for both roles: an append-only
  timeline of creation, every status change with old/new status and actor, and
  staff notes. Staff can append a note; instructors read only. The API exposes no
  route that can edit or delete an event.
- Seeded demo users, five classes, three rooms, 11 upcoming sessions plus six
  recent past sessions with settled bookings across the eight-week window, six
  members (one expired), bookings across several classes and all five statuses,
  four demo bookings on the first session, a demo staff note, and two co-taught
  sessions.

## Files created/modified

### Goal 9 additions
- Server
  - `server/src/services/booking.service.js` (`getBookingHistory`,
    `addBookingNote`, event serialisation with sanitised actor)
  - `server/src/controllers/booking.controller.js` (`history`, `addNote`)
  - `server/src/routes/booking.routes.js` (`GET /:id/history`,
    staff-only `POST /:id/notes`)
  - `server/src/validation/booking.js` (`bookingNoteSchema`, trimmed 1–1000)
  - `server/prisma/seed.js` (actor on seeded events, one idempotent demo note)
  - `server/tests/booking-history.test.js` (8 tests)
- Client
  - `client/src/components/bookings/BookingHistoryModal.jsx`
  - `client/src/pages/BookingsPage.jsx` (History action on every row)
  - `client/src/api/bookings.js` (`fetchBookingHistory`, `addBookingNote`)
- Docs
  - `docs/architecture.md`, `docs/schema.md`, `docs/plan.md`,
    `docs/decisions.md` (Decisions 22 and 23), `docs/ai-prompts.md`
  - `PROGRESS.md`, `SUBMISSION.md`

### Goal 8 additions
- Server
  - `server/src/utils/visibility.js` (shared staff/instructor session scope)
  - `server/src/utils/dates.js` (`startOfWeek`, Monday 00:00 UTC)
  - `server/src/services/dashboard.service.js` (headline counts, breakdowns,
    eight-week attendance buckets)
  - `server/src/controllers/dashboard.controller.js`
  - `server/src/routes/dashboard.routes.js` (`GET /api/dashboard`, authenticated)
  - `server/src/routes/index.js` (route mount)
  - `server/src/services/booking.service.js` (uses the shared visibility helper)
  - `server/prisma/seed.js` (five older sessions with settled bookings)
  - `server/tests/dashboard.test.js` (6 tests)
- Client
  - `client/src/pages/DashboardPage.jsx` (analytics landing view)
  - `client/src/components/dashboard/StatCard.jsx`
  - `client/src/components/dashboard/AttendanceChart.jsx`
  - `client/src/api/dashboard.js`
  - `client/src/pages/BookingsPage.jsx` (read `status` and `classId` deep links)
- Docs
  - `docs/architecture.md`, `docs/schema.md`, `docs/plan.md`,
    `docs/decisions.md` (Decisions 20 and 21), `docs/ai-prompts.md`
  - `PROGRESS.md`, `SUBMISSION.md`

### Goal 7 additions
- Server
  - `server/src/validation/session.js` (`recurringSessionSchema`, weekday and
    date-range rules)
  - `server/src/services/session.service.js` (`generateRecurringSessions`,
    `getSessionAttendanceCsv`, CSV escaping and filename slug)
  - `server/src/controllers/session.controller.js` (`generateRecurring`,
    `attendanceCsv`)
  - `server/src/routes/session.routes.js` (`POST /recurring`,
    `GET /:id/attendance.csv` under the staff guard)
  - `server/tests/recurring.test.js` (11 tests)
- Client
  - `client/src/components/sessions/RecurringScheduleModal.jsx`
  - `client/src/pages/ClassDetailPage.jsx` (Generate schedule entry point, CSV
    row action, download handling)
  - `client/src/api/sessions.js` (`generateRecurringSessions`,
    `fetchAttendanceCsv`)
  - `client/src/lib/download.js` (blob download helper)
- Docs
  - `docs/architecture.md`, `docs/schema.md`, `docs/plan.md`,
    `docs/decisions.md` (Decisions 18 and 19), `docs/ai-prompts.md`
  - `PROGRESS.md`, `SUBMISSION.md`

### Goals 1–6 and earlier
See the previous revisions in git. Highlights: full Prisma schema, auth/user
services and tests, React shell, class management, rooms/sessions, bookings,
co-instructors, booking search and docs.

## Database

- SQLite `server/prisma/dev.db`; test DB `server/prisma/test.db` reset per run.
- Tables: `User`, `Room`, `Class`, `Session`, `SessionInstructor`, `Member`,
  `Booking`, `BookingEvent`, `MembershipAlertDismissal`.
- Seeded: staff@studio.test, instructor@studio.test, priya@studio.test,
  diego@studio.test; classes Morning Ballet, Power Pilates, Contemporary Flow,
  Sunrise Yoga, Kids Hip Hop; rooms Studio A/B/C; 11 upcoming sessions plus six
  recent past sessions (five older history sessions with settled bookings); six
  members; bookings across Morning Ballet, Power Pilates, Sunrise Yoga, Kids Hip
  Hop and Contemporary Flow with all five statuses; Priya and Diego co-teach two
  sessions; seeded status events carry the staff actor and one demo staff note is
  added once.
- No schema migration was needed in Goals 5–9. Recurring patterns are expanded
  into ordinary `Session` rows; attendance CSV is derived at request time; the
  dashboard aggregates existing `Session` and `Booking` rows; the booking
  timeline uses the `BookingEvent` table created in Phase 0.
- Browser tests have added local-only data: `Test Booker`, `Jordan Blake`,
  extra sessions on 7/20 Dec and earlier. These are not seed records. The Goal 7
  temporary generation/conflict sessions were deleted after verification.

## Tests executed and results

| Command / check | Result |
|-----------------|--------|
| `npm --prefix server test` | 10 files, **107 tests passed** (auth 10, authorization 7, classes 11, sessions 15, bookings 18, co-instructors 8, booking-search 13, recurring 11, dashboard 6, booking-history 8) |
| `npm --prefix client run build` | Production build succeeded |
| Browser (staff): booking history | Opened History on a cancelled booking; modal showed the booked/cancelled times, the append-only notice, and CREATED → STATUS_CHANGED events with old/new status |
| Browser (staff): add note | Typed and submitted a note; toast “Note added to Luis Romero.” appeared and a new STAFF NOTE entry showed the note plus “By Ava Thompson · Studio staff” |
| Browser (instructor): booking history | Scoped list showed 22 matches (only Marcus's sessions); the history was read-only with “Instructors can read this timeline. Only studio staff can add notes.” and no textarea or Add note button |
| Browser: session restore | Staff token restored; the studio-wide list returned to 50 matches |
| Browser console during Goal 9 flows | No application errors |
| Browser: mutation surface | The history modal exposed only Close/Add note; no edit, delete or remove control appeared |
| Seed | Rerunnable; status events gained the staff actor on new rows and one demo note was added without duplicating on rerun |

## Known issues / notes

- JWT in `localStorage` and stateless logout remain documented trade-offs.
- Recurring generation is synchronous with a 366-day cap and a 30-second
  transaction timeout; a multi-year pattern would need a background job
  (Decision 18).
- The recurring duplicate rule is per class/date/start time, so different
  classes can still run at the same time in different rooms.
- Attendance CSV is generated per request, includes every status, and is
  staff-only. It is not a stored audit record; Goal 9's event timeline is
  (Decision 19).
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
  Dashboard weeks therefore start Monday 00:00 UTC and include the current week.
- Rooms cannot be archived or renamed from the UI yet.
- Dashboard metrics are recomputed per request with aggregate queries. That is
  cheap for one studio; a larger deployment would want scheduled summary tables
  (Decision 20). Status/class breakdowns cover all visible bookings, while the
  headline numbers use the specific windows documented above.
- The booking timeline is immutable at the application layer: no event update or
  delete route exists, and tests assert every mutation method returns 404. The
  schema stays portable rather than adding a SQLite/Postgres-specific trigger; a
  production database should also revoke UPDATE/DELETE grants from the app role
  (Decision 22). A mistaken note can only be followed by a clarifying note.
- Seeded or older events with no actor display as “Recorded by the studio
  system”; new events always record the signed-in staff account.
- Timeline reads return every event for one booking without pagination. A single
  booking's history is naturally small.
- PostgreSQL deployment is prepared but not exercised yet.
- Browser accessibility snapshots are truncated in this environment; DOM
  inspection + screenshots are used. Not an app bug.

## Next action

Wait for `NEXT`. Then implement **Goal 10: expiring membership alerts** only — an
alerts area for memberships expiring within seven days or already expired, with a
count badge in the navigation and staff dismissal that reappears when a new later
expiry date again falls within the window. Include tests, UI, docs and a commit.
