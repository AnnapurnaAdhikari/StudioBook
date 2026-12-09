# Project progress

> Recovery file. If the session is interrupted, read this first, then
> `README.md` and the goal currently marked in progress.

## Current phase

Phase 0 complete. Goals 1–7 complete. **Stopped and waiting for `NEXT` before
starting Goal 8.**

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

## Pending goals

| # | Goal | Status |
|---|------|--------|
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
- Seeded demo users, five classes, three rooms, 11 upcoming sessions plus a
  recent past session, six members (one expired), bookings across several
  classes and statuses (BOOKED, CANCELLED, ATTENDED, NO_SHOW), four demo
  bookings on the first session, and two co-taught sessions.

## Files created/modified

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
  Sunrise Yoga, Kids Hip Hop; rooms Studio A/B/C; 11 upcoming sessions plus a
  past Morning Ballet; six members; bookings across Morning Ballet, Power
  Pilates, Sunrise Yoga and Contemporary Flow with BOOKED, CANCELLED, ATTENDED
  and NO_SHOW rows; Priya and Diego co-teach two sessions.
- No schema migration was needed in Goals 5–7. Recurring patterns are expanded
  into ordinary `Session` rows; attendance CSV is derived at request time.
- Browser tests have added local-only data: `Test Booker`, `Jordan Blake`,
  extra sessions on 7/20 Dec and earlier. These are not seed records. The Goal 7
  temporary generation/conflict sessions were deleted after verification.

## Tests executed and results

| Command / check | Result |
|-----------------|--------|
| `npm --prefix server test` | 8 files, **93 tests passed** (auth 10, authorization 7, classes 11, sessions 15, bookings 18, co-instructors 8, booking-search 13, recurring 11) |
| `npm --prefix client run build` | Production build succeeded |
| Browser (staff): class detail | Generate schedule and per-session CSV actions render; no console errors |
| Browser (staff): recurring modal | Sunrise Yoga, 4–18 Jan 2027, Mondays, 09:00, Studio A, Marcus Lee; preview reported 3 dates |
| Browser (staff): generation result | Created 2 (04 and 18 Jan), skipped 1 (11 Jan) with both ROOM and INSTRUCTOR conflicts against a pre-created Power Pilates session; class table refreshed to 4 rows |
| Browser (staff): CSV API | 200, `text/csv; charset=utf-8`, `attachment; filename="attendance-morning-ballet-2026-12-07-0800.csv"`, header plus ATTENDED and NO_SHOW rows |
| Browser (staff): CSV button | Clicking CSV on the 07 Dec session produced the toast “Attendance for 07 Dec 2026 at 08:00 was exported.” |
| Browser console during Goal 7 flows | No application errors |
| Cleanup | The three temporary 2027 sessions were deleted through the API; no bookings were attached |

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
- Rooms cannot be archived or renamed from the UI yet.
- The dashboard is still a placeholder until Goal 8.
- PostgreSQL deployment is prepared but not exercised yet.
- Browser accessibility snapshots are truncated in this environment; DOM
  inspection + screenshots are used. Not an app bug.

## Next action

Wait for `NEXT`. Then implement **Goal 8: dashboard and analytics** only — the
landing view with sessions today, bookings made today, no-shows this week and
members currently waitlisted, a status/class breakdown, and an eight-week
attendance chart. Include tests, UI, docs, seed updates if useful, and commit.
