# Project progress

> Recovery file. If the session is interrupted, read this first, then
> `README.md` and the goal currently marked in progress.

## Current phase

Phase 0 complete. Goals 1–5 complete. **Stopped and waiting for `NEXT` before
starting Goal 6.**

## Completed goals

| # | Goal | Status |
|---|------|--------|
| 0 | Project inspection and environment setup | Done |
| 1 | Accounts and roles | Done — 17 tests, UI verified |
| 2 | Classes | Done — 11 tests, UI verified, archive preserves sessions/bookings |
| 3 | Sessions inside classes | Done — 15 tests, UI verified, conflict detection and class detail |
| 4 | Booking lifecycle and business rules | Done — 18 tests, UI verified, atomic capacity and FIFO promotion |
| 5 | Co-instructors | Done — 8 tests, UI verified, staff assignment and instructor timetable |

## Pending goals

| # | Goal | Status |
|---|------|--------|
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
- Seeded demo users, five classes, three rooms, 11 sessions, six members
  (one expired), four demo bookings and two co-taught sessions.

## Files created/modified

### Goal 5 additions
- Server
  - `server/src/services/sessionInstructor.service.js`
  - `server/src/validation/sessionInstructor.js`
  - `server/src/controllers/session.controller.js` (`mine`, add/remove handlers)
  - `server/src/routes/session.routes.js` (`GET /mine` before staff guard; co-instructor routes)
  - `server/src/services/session.service.js` (coInstructors include/serialise, `listMySessions`)
  - `server/prisma/schema.prisma` (bookedCount comment correction)
  - `server/tests/co-instructors.test.js` (8 tests)
  - `server/prisma/seed.js` (two seeded co-instructor assignments)
- Client
  - `client/src/api/sessions.js` (`fetchMySessions`, add/remove co-instructor)
  - `client/src/components/sessions/CoInstructorModal.jsx`
  - `client/src/pages/MySessionsPage.jsx`
  - `client/src/pages/ClassDetailPage.jsx` (Co-teach action, names in table, modal)
  - `client/src/pages/DashboardPage.jsx` (accurate instructor copy + timetable link)
  - `client/src/App.jsx`, `client/src/navigation.js` (instructor route/nav)
- Docs
  - `docs/architecture.md`, `docs/schema.md`, `docs/plan.md`,
    `docs/decisions.md` (Decision 12 update, Decision 15),
    `docs/ai-prompts.md`
  - `PROGRESS.md`, `SUBMISSION.md`

### Goals 1–4 and earlier
See the previous revisions in git. Highlights: full Prisma schema, auth/user
services and tests, React shell, class management, rooms/sessions, bookings and
docs.

## Database

- SQLite `server/prisma/dev.db`; test DB `server/prisma/test.db` reset per run.
- Tables: `User`, `Room`, `Class`, `Session`, `SessionInstructor`, `Member`,
  `Booking`, `BookingEvent`, `MembershipAlertDismissal`.
- Seeded: staff@studio.test, instructor@studio.test, priya@studio.test,
  diego@studio.test; classes Morning Ballet, Power Pilates, Contemporary Flow,
  Sunrise Yoga, Kids Hip Hop; rooms Studio A/B/C; 11 sessions over the next
  seven days; six members; bookings on the first session; Priya co-teaches the
  first Morning Ballet and Diego co-teaches a Power Pilates session.
- No schema migration was needed in Goal 5; `SessionInstructor` was created in
  Phase 0. Only a schema comment was corrected.
- Browser tests added a 20 Dec session (capacity 1), a 7 Dec past session, a
  `Test Booker` member and a `Jordan Blake` instructor to the dev database.
  These are local dev data only, not seed records.

## Tests executed and results

| Command / check | Result |
|-----------------|--------|
| `npm --prefix server test` | 6 files, **69 tests passed** (auth 10, authorization 7, classes 11, sessions 15, bookings 18, co-instructors 8) |
| `npm --prefix client run build` | Production build succeeded |
| Browser: class detail shows `+ Priya Nair` under the primary instructor | Passed |
| Browser: Co-teach modal lists primary and co-instructors; add Diego → two rows and updated options | Passed |
| Browser: remove Diego → row and table return to Priya only | Passed |
| Browser: instructor nav shows only Dashboard and My sessions | Passed |
| Browser: My sessions lists the co-taught Morning Ballet plus four primary sessions with correct badges | Passed |
| Browser: Upcoming/Past/All filters (5 upcoming, empty past state) | Passed |
| Browser: direct API as instructor — `/api/sessions` 403, `/api/classes` 403, `/api/sessions/mine` 200 | Passed |
| Browser: `/classes` shows Access denied for an instructor | Passed |
| Browser console errors during co-instructor flows | None |

## Known issues / notes

- JWT in `localStorage` and stateless logout remain documented trade-offs.
- Instructors cannot view bookings for their sessions yet; Goal 6 adds the
  cross-session booking list scoped to the sessions the viewer can see.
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

Wait for `NEXT`. Then implement **Goal 6: finding bookings** only — one
server-side list across every visible session with text search over member name
and email, class/session/status filters, sorting and pagination with a total
count, plus the tests, UI, docs and commit.
