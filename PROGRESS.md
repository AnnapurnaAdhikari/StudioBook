# Project progress

> Recovery file. If the session is interrupted, read this first, then
> `README.md` and the goal currently marked in progress.

## Current phase

Phase 0 complete. Goals 1–3 complete. **Stopped and waiting for `NEXT` before
starting Goal 4.**

## Completed goals

| # | Goal | Status |
|---|------|--------|
| 0 | Project inspection and environment setup | Done |
| 1 | Accounts and roles | Done — 17 tests, UI verified |
| 2 | Classes | Done — 11 tests, UI verified, archive preserves sessions/bookings |
| 3 | Sessions inside classes | Done — 15 tests, UI verified, conflict detection and class detail |

## Pending goals

| # | Goal | Status |
|---|------|--------|
| 4 | Booking lifecycle and business rules | Not started |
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
  instructor, duration and capacity. Duration and capacity default from the
  class and can be overridden per session. Room/instructor overlaps are rejected
  server-side; touches (10:00 after 09:00–10:00) are allowed. Sessions in
  archived classes are rejected, sessions with bookings cannot be deleted, and
  sessions cannot cross midnight.
- Class detail page at `/classes/:id` shows metadata and all its sessions, with
  archive/restore available in place.
- Seeded demo users, five classes, three rooms and 11 sessions across the next
  week.

## Files created/modified

### Goal 3 additions
- Server
  - `server/src/validation/room.js`
  - `server/src/validation/session.js`
  - `server/src/services/room.service.js`
  - `server/src/services/session.service.js`
  - `server/src/controllers/room.controller.js`
  - `server/src/controllers/session.controller.js`
  - `server/src/routes/room.routes.js`
  - `server/src/routes/session.routes.js`
  - `server/src/routes/index.js` (mount `/api/rooms`, `/api/sessions`)
  - `server/tests/sessions.test.js`
  - `server/tests/helpers/db.js` (cached password hashing for fixtures)
  - `server/prisma/seed.js` (rooms and a relative week of sessions)
- Client
  - `client/src/api/sessions.js`, `client/src/api/rooms.js`
  - `client/src/api/classes.js` (`fetchClass`)
  - `client/src/components/sessions/SessionFormModal.jsx`
  - `client/src/pages/ClassDetailPage.jsx`
  - `client/src/pages/RoomsPage.jsx`
  - `client/src/pages/ClassesPage.jsx` (title links to detail)
  - `client/src/navigation.js`, `client/src/App.jsx`
- Docs
  - `docs/architecture.md`, `docs/schema.md`, `docs/plan.md`,
    `docs/decisions.md` (Decisions 10–12), `docs/ai-prompts.md`
  - `PROGRESS.md`, `SUBMISSION.md`

### Goals 1–2 and earlier
See the previous revisions in git. Highlights: full Prisma schema, auth/user
services and tests, React shell, class management and docs.

## Database

- SQLite `server/prisma/dev.db`; test DB `server/prisma/test.db` reset per run.
- Tables: `User`, `Room`, `Class`, `Session`, `SessionInstructor`, `Member`,
  `Booking`, `BookingEvent`, `MembershipAlertDismissal`.
- Seeded: staff@studio.test, instructor@studio.test, priya@studio.test,
  diego@studio.test; classes Morning Ballet, Power Pilates, Contemporary Flow,
  Sunrise Yoga, Kids Hip Hop; rooms Studio A/B/C; 11 sessions over the next
  seven days. Passwords in `SUBMISSION.md`.
- No schema change was needed in Goal 3; `Room` and `Session` were created in
  Phase 0. Studio D was added through the UI while testing and remains in the
  dev database only.

## Tests executed and results

| Command / check | Result |
|-----------------|--------|
| `npm --prefix server test` | 4 files, **43 tests passed** (auth 10, authorization 7, classes 11, sessions 15) |
| `npm --prefix client run build` | Production build succeeded |
| Browser: class list session counts and title link to detail | Passed |
| Browser: seeded sessions appear with date, weekday, room, instructor, capacity | Passed |
| Browser: scheduling at a clashing time shows `Scheduling conflict: Room Studio A…` | Passed |
| Browser: schedule 12:00, 90 min, 15 seats → row created with override | Passed |
| Browser: edit capacity 15 → 18 | Passed |
| Browser: delete with confirmation → row removed | Passed |
| Browser: archive class from detail → banner shown, schedule disabled, sessions kept; restore re-enables | Passed |
| Browser: Rooms page create Studio D; duplicate name shows friendly 409 message | Passed |
| Browser: instructor sidebar only Dashboard; `/rooms` and `/classes/:id` show Access denied | Passed |
| Browser console errors during session flows | None |

## Known issues / notes

- JWT in `localStorage` and stateless logout remain documented trade-offs.
- Instructors cannot read classes or sessions yet (Decisions 9 and 12); Goal 5
  adds the instructor-scoped session list.
- Overlap detection is check-then-write inside a transaction; simultaneous
  scheduling requests could race. Documented in Decision 11 with the Postgres
  exclusion-constraint fix.
- Studio timezone is effectively UTC and DST is not modelled (Decision 10).
- Rooms cannot be archived or renamed from the UI yet; the schema supports the
  flag, but the brief does not require it.
- Sessions can be scheduled in the past; the brief does not forbid it. Dashboard
  and booking rules will treat "today" consistently in Goal 8.
- The dashboard is still a role/permissions placeholder until Goal 8.
- PostgreSQL deployment is prepared but not exercised yet.
- Browser accessibility snapshots are truncated in this environment; DOM
  inspection + screenshots are used. Not an app bug.

## Next action

Wait for `NEXT`. Then implement **Goal 4: booking lifecycle and business rules**
only — members (name, email, membership expiry), book → Booked/Waitlisted by
atomic capacity, expiry rejection, cancellation with FIFO promotion, attendance
settlement after start, and the corresponding staff UI/tests/docs/commit.
