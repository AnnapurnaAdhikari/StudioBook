# Architecture

> Living document. Updated at the end of every milestone. This revision covers
> Phase 0 and Goals 1–6 (accounts, classes, sessions, bookings, co-instructors
> and server-side booking search).

## Moving pieces

| Piece | Technology | Responsibility | Runs where |
|-------|------------|----------------|------------|
| Browser app | React 19 + Vite 6, Tailwind CSS 4, React Router 7, Axios | Renders login, the role-aware shell, staff account management, classes, rooms, session scheduling, members, the session booking screen and the studio-wide booking search. Holds the JWT and attaches it to API calls. | Static build; Vite dev server on `localhost:5173` in development, static hosting in production |
| HTTP API | Node.js 26 + Express 4 (ES modules) | Authentication, authorisation, validation, business rules, all database access. | `localhost:4000` in development, a Node host in production |
| Data access | Prisma 6 | Typed queries, schema management, interactive transactions for schedule validation. | Inside the API process |
| Database | SQLite in development; PostgreSQL for deployment | Durable relational storage with foreign keys and transactions. | Local file `server/prisma/dev.db`; managed Postgres in production |
| Auth | JWT (HS256) + bcrypt (bcryptjs) | Stateless bearer tokens, password hashing. | Token issued and verified by the API |

```
Browser (React SPA)
  │  HTTPS JSON + Bearer token
  ▼
Express API  ──►  Prisma Client  ──►  SQLite (dev) / PostgreSQL (prod)
  │
  └─ auth middleware: verify JWT, reload user + role from DB
```

### Why the API owns every rule

The SPA hides navigation and actions that a role cannot use, but that is only a
usability measure. Every endpoint re-checks the authenticated user's role from
the database on each request (`requireAuth` → `requireRole`), and every mutation
is validated again on the server with Zod. A direct HTTP request with an
instructor token to a staff-only endpoint returns `403 FORBIDDEN`; this is
covered by an automated test.

## Implemented modules

| Module | Status | Notes |
|--------|--------|-------|
| Accounts and roles | Complete | Staff-only account administration; instructor access denied server-side |
| Classes | Complete | Create, view, edit, archive, restore; archived classes filtered out by default |
| Rooms | Complete | Staff-managed list of physical spaces used when scheduling |
| Sessions | Complete | Date, time, room, primary instructor, duration and capacity with class defaults and per-session overrides; conflict detection |
| Members | Complete | Name, email and membership expiry; staff-only directory and editing |
| Bookings | Complete | Booked vs Waitlisted by atomic capacity, expiry rejection, cancellation with FIFO promotion, attendance settlement |
| Co-instructors | Complete | Staff add/remove any number of instructors per session; instructors see one scoped timetable |
| Booking search | Complete | One server-side list across every visible session with text search, class/session/status filters, sorting and pagination |

## Request path: signing in and opening the staff-only team screen

1. `LoginPage` posts `{ email, password }` to `POST /api/auth/login` through the
   shared Axios client.
2. Express applies CORS, JSON parsing and the login rate limiter, then Zod
   normalises the email and validates the body.
3. `auth.service.authenticate` looks the account up by email and runs a bcrypt
   comparison. Unknown emails are compared against a dummy hash so timing does
   not disclose whether an account exists. Failure returns a generic `401`.
4. On success the service signs a 12-hour JWT containing the user id and role.
   The response contains the token and a sanitised user object (never the hash).
5. The browser stores the token in `localStorage`, updates `AuthContext`, and
   React Router renders the dashboard. The request interceptor attaches
   `Authorization: Bearer <token>` to later calls.
6. Navigating to `/team` becomes `GET /api/users`. `requireAuth` verifies the
   signature and expiry, then reloads the user from the database so a changed
   role or deleted account takes effect immediately. `requireRole('STAFF')`
   allows or rejects the request. Prisma returns the rows, the service strips
   fields down to the safe shape, and the table renders.
7. If the API returns `401` for any non-login request, the Axios interceptor
   clears the token and emits an event; `AuthContext` signs the UI out and the
   protected route sends the browser to `/login`.

## Request path: creating and archiving a class

1. Staff open `/classes`. The page requests `GET /api/classes?status=active`.
   The router's staff guard hides the screen from instructors, and the API
   independently rejects an instructor token with `403`.
2. "New class" posts the form to `POST /api/classes`. Zod validates title,
   description, discipline, duration (5–480) and capacity (1–1000), rejecting
   unknown fields so `archived` cannot be set directly.
3. `class.service.createClass` writes one row and returns it with a session
   count. The React page refetches the active list so the table reflects the
   server, not an optimistic guess.
4. Archiving posts to `/api/classes/:id/archive`. The service flips `archived`
   and stamps `archivedAt`; it never touches `Session` or `Booking` rows. The
   default list query filters `archived: false`, while
   `?status=archived` and `?status=all` expose archived templates to staff.
5. Restore clears the flag and timestamp. Repeated archive/restore actions
   return `409` with a specific error code (`ALREADY_ARCHIVED` / `NOT_ARCHIVED`).

## Request path: scheduling a session

1. Staff open a class from `/classes`; the detail route `/classes/:id` loads the
   class, its sessions, rooms and the user list in parallel. Instructors are
   denied both by the route guard and by the API.
2. "Schedule session" posts to `POST /api/sessions` with `classId`, `date`
   (`YYYY-MM-DD`), `startTime` (`HH:mm`), `roomId` and `primaryInstructorId`.
   `duration` and `capacity` are optional; when omitted the service copies the
   class defaults, and when supplied Zod enforces 5–480 minutes and 1–1000
   seats.
3. The service opens a Prisma interactive transaction. It reloads the class to
   reject an archived template, verifies that the instructor account has the
   instructor role and that the room exists and is active, then checks the new
   interval against every session in the adjacent dates that shares the room or
   the instructor. Overlap is strict interval intersection, so a 09:00–10:00
   session and a 10:00–11:00 session do not conflict.
4. A conflict returns `409 SCHEDULE_CONFLICT` with structured `conflicts` that
   name the room or instructor and the clashing session. A session that would
   cross midnight returns `422 INVALID_TIME_RANGE`.
5. Editing re-runs the same checks but excludes the session being edited, so
   saving its own values never conflicts with itself. Deleting is refused with
   `409 SESSION_HAS_BOOKINGS` once any booking row references the session; that
   protects booking history added in Goal 4.
6. Times are studio wall-clock time: a date-only value plus an `HH:mm` string,
   both rendered as UTC. This keeps the displayed calendar date stable for
   every viewer rather than shifting with browser time zones.

## Request path: booking a member into a session

1. Staff open a class detail page and press **Bookings** on one session. The
   modal loads the session, its bookings and the member directory in parallel:
   `GET /api/sessions/:id`, `GET /api/bookings?sessionId=…`, `GET /api/members`.
   All three endpoints are staff-only at the API, not just in the UI.
2. Booking posts `{ memberId, sessionId }` to `POST /api/bookings`. Zod rejects
   unknown fields, so a client cannot choose `status` directly.
3. The service opens a transaction. It reloads the session and member, refuses
   an expired membership with `409 MEMBERSHIP_EXPIRED`, and refuses a second
   active booking for the same member/session with `409 ALREADY_BOOKED`.
   `activeSlot` (1 for active rows, NULL otherwise) backs this with a unique
   index that works on SQLite and PostgreSQL.
4. Capacity is reserved with one conditional update:
   `UPDATE Session SET bookedCount = bookedCount + 1 WHERE id = ? AND bookedCount < capacity`.
   Exactly one concurrent request can move the counter into the last seat, so
   overbooking is impossible. A successful reservation creates a `BOOKED`
   row; a failed one creates a `WAITLISTED` row. Every creation writes a
   `CREATED` `BookingEvent`.
5. Cancelling posts to `/api/bookings/:id/cancel`. A `BOOKED` row drops
   `bookedCount` and promotes the oldest `WAITLISTED` row (ordered by
   `bookedAt`, then id) in the same transaction; the waitlist row becomes
   `BOOKED` and `bookedCount` returns to capacity. A `WAITLISTED` row can be
   cancelled without changing occupancy.
6. Once the session start has passed, a `BOOKED` row can be settled to
   `ATTENDED` or `NO_SHOW` via `/api/bookings/:id/settle`. Before the start,
   settling is refused; cancelling a `BOOKED` seat after the start is refused
   in favour of settlement. Every transition appends a `STATUS_CHANGED` event
   with the actor, so history is never overwritten.
7. The modal disables expired members and members already holding an active
   booking, but the server repeats every check and returns a readable message
   for each rejected transition.

## Request path: co-instructors and the instructor timetable

1. Staff press **Co-teach** on a session row in the class detail page. The
   modal posts `{ instructorId }` to `POST /api/sessions/:id/co-instructors`.
   The service reloads the session and account, rejects a missing session or
   user (`404`), a non-instructor account (`422 NOT_AN_INSTRUCTOR`), the primary
   instructor (`409 PRIMARY_INSTRUCTOR`) and a duplicate assignment
   (`409 ALREADY_CO_INSTRUCTOR`). The unique `(sessionId, instructorId)` index
   also settles simultaneous adds.
2. Removing posts to `DELETE /api/sessions/:id/co-instructors/:instructorId`.
   Only the junction row is deleted; the instructor account and the session
   remain. A missing assignment returns `404 CO_INSTRUCTOR_NOT_FOUND`.
   Deleting a session cascades its co-instructor rows.
3. Both endpoints are staff-only. The response is the refreshed session,
   including `coInstructors`, so the modal and table update from server truth.
4. An instructor opens `/my-sessions`, which calls `GET /api/sessions/mine`.
   The query is scoped by the authenticated user id from the token:
   `primaryInstructorId = me OR coInstructors.some(instructorId = me)`. No
   client-supplied instructor id is accepted, so an instructor cannot widen the
   list. Instructors without assignments see the empty state; staff are refused
   with `403` and use the full staff schedule instead.
5. The timetable shows date, class, time, room, teaching role and seat count,
   with Upcoming/Past/All filters. It is read-only: instructors cannot edit a
   session, manage co-instructors or open the staff schedule (`403`).

## Request path: finding bookings

1. `/bookings` calls `GET /api/bookings` with optional `search`, `classId`,
   `sessionId`, `status`, `sort`, `direction`, `page` and `pageSize`. Zod
   validates and coerces the query; empty values mean "no filter".
2. Visibility is applied inside the database query. Staff see every booking.
   An instructor is scoped with
   `session.primaryInstructorId = me OR session.coInstructors.some(instructorId = me)`.
   The id comes from the verified token, so a forged `sessionId` or `classId`
   cannot widen the result; an out-of-scope session returns an empty page rather
   than confirming that it exists.
3. Text search is an `OR` over member name and email using a `contains` match.
   SQLite's LIKE is case-insensitive for ASCII; the deployment path adds
   Prisma's `mode: 'insensitive'` for PostgreSQL (Decisions 16 and 17).
4. Class, session and status filters are combined with `AND`. Sorting is
   server-side: `bookedAt`, `status` (alphabetical) or `session` (date then start
   time), each with `asc`/`desc`. `bookedAt` and id tie-breakers make the order
   deterministic across pages.
5. The API runs a `count` and a `findMany` with `skip`/`take`, then returns
   `bookings`, `pagination` (`page`, `pageSize`, `total`, `totalPages`,
   `hasNextPage`, `hasPreviousPage`) and the applied `filters`. An out-of-range
   page is clamped to the last page.
6. `GET /api/bookings/options` returns the class and session choices scoped the
   same way, so the dropdowns cannot leak another instructor's schedule.
7. The page debounces the search box by 300 ms, keeps filters in component
   state and replaces the table with the server's page. It never downloads the
   full booking set. A request counter prevents a slow earlier response from
   overwriting a newer one. The only per-booking action is **Open class** for
   staff, which links to the existing session management screen.
8. Reading is allowed to both roles; creating, cancelling and settling remain
   staff-only and still return `403` for instructors.

## Security notes

- bcrypt cost factor 12; passwords are never logged or returned.
- JWT secret is read from environment variables, must be at least 32 characters,
  and the process refuses to start in production with the development secret.
- Login is rate limited (10 attempts per 15 minutes per IP by default).
- Helmet sets standard security headers; CORS only allows configured origins.
- Role checks are server-side and read from the database, not trusted from the
  token payload.
- Validation errors and unexpected errors are normalised into a stable JSON
  error envelope. Internal error detail is hidden in production.
- Schedule validation is server-side and transactional; the UI's disabled
  states and hints are convenience only.
- Capacity is enforced with a single conditional increment, not a
  read-then-write check. Membership expiry and status transitions are
  re-validated inside the booking transaction.
- Co-instructors are a separate junction table rather than extra columns on
  `Session`, so "any number" is bounded only by instructors. The primary
  instructor stays on `Session` and is excluded from the junction.
- Role checks are repeated on co-instructor assignment even though the UI only
  offers instructor accounts; the client list is a convenience.
- Booking search is scoped in the query from the authenticated user's id.
  Instructor result sets and filter options contain only sessions they lead or
  co-teach; pagination and totals are computed after that scope is applied, so a
  count cannot reveal hidden bookings.
- Search, filtering, sorting and pagination are server-side. The browser sends
  parameters and renders one page; it never receives the full table.

## What was deliberately not built

- **Self-service registration.** Accounts are created by studio staff, which
  matches how a studio actually onboards employees. There is no public sign-up.
- **Server-side token revocation.** Logout is a client-side discard of a
  stateless JWT. A denylist or refresh-token rotation is the next step if
  immediate revocation became a requirement; the trade-off is recorded in
  `docs/decisions.md`.
- **Password reset by email.** No email provider is configured, and inventing
  one would be fake functionality.
- **Multi-tenant studios.** The schema assumes one studio.
- **Native mobile app and offline mode.**
- Stretch ideas from the brief (payments, reminders, public schedule, payroll)
  are out of scope until all ten mandatory goals are complete.
- Recurring generation, attendance CSV, analytics, booking history UI and
  membership alerts are not implemented yet; they arrive in Goals 7–10. Their
  tables already exist (see `docs/schema.md`). Basic booking events are written
  now and gain a read API in Goal 9.
- Concurrent scheduling requests could both pass the overlap check before
  either writes. Studio staffing is a low-concurrency, one-studio workflow, and
  the check runs inside a write transaction; a database exclusion constraint
  would be the next hardening step. Recorded in `docs/decisions.md`.
