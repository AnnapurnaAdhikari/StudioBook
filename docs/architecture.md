# Architecture

> Living document. Updated at the end of every milestone. This revision covers
> Phase 0, Goals 1–10 (accounts, classes, sessions, bookings, co-instructors,
> server-side booking search, recurring generation, attendance CSV, the
> dashboard, the append-only booking timeline and membership expiry alerts),
> public instructor registration, optional Google sign-in, and the live Render
> deployment.

## Moving pieces

| Piece | Technology | Responsibility | Runs where |
|-------|------------|----------------|------------|
| Browser app | React 19 + Vite 6, Tailwind CSS 4, React Router 7, Axios | Renders login, the role-aware shell, the analytics dashboard, staff account management, classes, rooms, session scheduling, recurring generation, members, the session booking screen, the studio-wide booking search, the append-only booking timeline, membership alerts and CSV downloads. Holds the JWT and attaches it to API calls. | Vite dev server on `localhost:5173` in development; in production the API process serves the built `client/dist` files |
| HTTP API | Node.js 26 + Express 4 (ES modules) | Authentication, authorisation, validation, business rules, all database access. In production it also serves the SPA and its client-side routes. | `localhost:4000` in development; one Node web service in production |
| Data access | Prisma 6 | Typed queries, schema management, interactive transactions for schedule validation. | Inside the API process |
| Database | SQLite in development; PostgreSQL for deployment | Durable relational storage with foreign keys and transactions. | Local file `server/prisma/dev.db`; managed Postgres in production |
| Auth | JWT (HS256) + bcrypt (bcryptjs); optional Google OAuth 2.0 | Stateless bearer tokens, password hashing, verified-email Google sign-in. | Token issued and verified by the API; Google authorization code exchanged server-side |

```
Browser (React SPA)
  │  HTTPS JSON + Bearer token
  ▼
Express API  ──►  Prisma Client  ──►  SQLite (dev) / PostgreSQL (prod)
  │
  └─ auth middleware: verify JWT, reload user + role from DB
```

The prepared production topology collapses the browser app and API into one
process, so there is one public origin to deploy and no separate API base URL:

```
Browser
  │  HTTPS, same origin
  ▼
Render web service (Express)
  ├─ /api/*  → routes → services → Prisma → Render Postgres
  └─ *       → client/dist static assets, index.html fallback for SPA routes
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
| Recurring generation | Complete | Staff repeat one class/instructor/room/time across selected weekdays and a date range; the batch reports created and skipped sessions with conflict reasons |
| Attendance CSV | Complete | Staff download a session's bookings with member, contact, status and timestamps as an escaped CSV file |
| Dashboard | Complete | Landing view with four role-scoped headline numbers, status and class breakdowns, and an eight-week attendance chart; all metrics computed server-side |
| Booking history | Complete | Append-only per-booking timeline of creation, every status change with old/new status and actor, plus staff notes; no edit or delete path exists |
| Membership alerts | Complete | Staff-only area for memberships already expired or expiring within seven days, with a navigation count badge and dismissal tied to the expiry date that was seen |
| Public authentication | Complete | Instructor self-registration, password sign-in, and optional Google sign-in gated by server-reported configuration |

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

## Request path: registration and Google sign-in

1. `/register` posts `{ name, email, password }` to `POST /api/auth/register`.
   Zod normalises and validates the body, and the service writes the account
   with the `INSTRUCTOR` role. The role is not accepted from the request, so a
   public form cannot create studio staff. A duplicate email returns
   `409 EMAIL_IN_USE`; the unique index also settles simultaneous attempts.
   Success returns `201` with a JWT, and the browser lands on the scoped
   instructor dashboard.
2. The sign-in and registration screens call `GET /api/auth/providers`. The
   server reports `{ google, registration }` by checking whether
   `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are configured. The Google
   control is enabled only for a configured deployment, so the button never
   dead-ends by accident.
3. Pressing **Continue with Google** performs a full-page navigation to
   `GET /api/auth/google`, not an Axios call. The server redirects to Google's
   consent screen with the client id, the derived redirect URI, the
   `openid email profile` scope and a signed 10-minute state JWT. No secret or
   access token reaches the browser at this point.
4. Google redirects to `GET /api/auth/google/callback`. The server verifies the
   state signature and audience, exchanges the authorization code at
   `oauth2.googleapis.com/token`, and reads the profile from the OpenID userinfo
   endpoint. An unverified email is rejected with `GOOGLE_EMAIL_UNVERIFIED`.
5. A verified email is matched to an existing account. A new email creates an
   instructor account with a random unusable password hash, so Google and
   password accounts share one `User` model and Google can never create staff.
   The API redirects to `/auth/callback#token=<jwt>`; the fragment is never sent
   to a server or access log. The page stores the token, calls
   `GET /api/auth/me`, and enters the app. Failures redirect to
   `/login#error=<code>`, which the sign-in page turns into a readable message.
   The callback route is intentionally not wrapped in the public-only guard: an
   incoming token must replace whatever session the tab currently holds, rather
   than being skipped because an older user is still signed in.
6. Both registration and Google sign-in are rate limited, and both ultimately
   issue the same 12-hour JWT described above. The callback is stateless: the
   signed state proves the flow started at this API without a session store.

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

## Request path: generating a recurring schedule

1. Staff open a class and choose **Generate schedule**. The modal collects a
   first and last date, one or more weekdays, a start time, a room, a primary
   instructor and optional duration/capacity overrides.
2. `POST /api/sessions/recurring` validates the payload with Zod. The range is
   inclusive and capped at 366 days; weekdays use `0` (Sunday) to `6`
   (Saturday), matching JavaScript's `getUTCDay()`; duplicate weekdays and an
   end date before the start date are rejected with `422`.
3. The service runs inside one transaction. It checks that the class is not
   archived and that the instructor and room are valid, then walks the range one
   UTC day at a time and considers only the selected weekdays.
4. For each candidate it first checks for a duplicate (same class, date and start
   time). Duplicates are reported as `DUPLICATE`, which makes a repeated run
   idempotent. Otherwise the same `assertNoScheduleConflicts` used by manual
   scheduling checks the room and primary instructor over the adjacent dates.
5. A clash does not abort the batch. It is returned as a skipped entry with
   `reason: 'SCHEDULE_CONFLICT'`, a human message and the structured
   `conflicts` that name the room or instructor. Unexpected errors still roll
   the whole transaction back, so the report never claims a partial write.
6. The response is `{ created, skipped, summary }`. `created` contains the new
   sessions in the same shape as the session list; `skipped` contains
   `{ date, startTime, reason, message, conflicts }`; `summary` counts
   candidates, creates and skips. The modal renders the report and refreshes the
   class session table.
7. Generation is staff-only. The UI hides the entry point from instructors, and
   the route returns `403` for an instructor token regardless of the interface.

## Request path: exporting attendance as CSV

1. A staff member clicks **CSV** on a session row. The browser calls
   `GET /api/sessions/:id/attendance.csv` through Axios with the bearer token and
   `responseType: 'blob'`, because the route is authenticated and cannot be a
   plain link.
2. The service loads the session's class, room and every booking with its member,
   ordered by member name and booking time. It does not filter by status: the
   export is the complete attendance/history for that session.
3. The response is generated on demand, not stored. It contains a header plus one
   row per booking with class, session date, start time, room, member name,
   member email, current status, booked time, cancellation time and settlement
   time.
4. Cells containing a comma, quote or line break are quoted and internal quotes
   are doubled. Text beginning with `=`, `+`, `-` or `@` is prefixed with an
   apostrophe so a member name cannot execute as a spreadsheet formula.
5. The API sets `Content-Type: text/csv; charset=utf-8` and an
   `attachment` `Content-Disposition` with a filename derived from the class
   title, date and start time. The client receives the blob, creates an object
   URL, triggers the download and releases the URL.
6. Export is staff-only, matching the booking and settlement surfaces. An
   instructor token receives `403`; an unknown session returns `404`.

## Request path: loading the dashboard

1. The dashboard is the authenticated landing route. On mount it calls
   `GET /api/dashboard` through the shared Axios client. The route requires a
   valid token but no particular role.
2. The service derives visibility from the verified user. Staff receive
   studio-wide numbers; an instructor is scoped to sessions they lead or
   co-teach with the same `sessionVisibilityWhere` helper used by the booking
   list. The browser never sends a user or scope id.
3. Four headline counts are computed in the database: sessions dated today,
   booking rows created today, `NO_SHOW` bookings on sessions in the current
   Monday–Sunday week, and distinct members with a `WAITLISTED` booking.
   "Bookings made today" counts creation, not current state, so a booking
   created and cancelled later the same day still counts.
4. Two breakdowns are returned. Status uses a server-side `groupBy` on
   `Booking.status` and is zero-filled in a fixed order. Class grouping happens
   per session first, because Prisma cannot group by a relation field, then rolls
   the per-session counts up to the class.
5. Attendance is bucketed into the last eight Monday-based UTC weeks, including
   the current week. Only bookings whose session date falls inside the window
   are fetched, and the rows are counted into `attended`, `noShow` and
   `cancelled` per bucket in the service. Weeks with no activity are returned
   with zeros rather than omitted.
6. The landing page renders four linked stat cards, a stacked attendance chart
   built with plain layout elements (no charting dependency), status bars and a
   class list. Stat-card links deep-link into the booking search with
   `?status=` or `?classId=`, which the booking page reads on mount.
7. Every metric is recomputed on each request. There is no cached report table
   to go stale, and no metric is calculated from data the browser already has.

## Request path: reading and extending a booking timeline

1. The **History** action on `/bookings` opens the timeline modal and calls
   `GET /api/bookings/:id/history` through the shared Axios client.
2. The service looks the booking up with the same `sessionVisibilityWhere`
   helper as the booking list and dashboard. Staff see every booking; an
   instructor only sees bookings on sessions they lead or co-teach. A hidden
   booking and a missing id both return `404`, so the endpoint cannot confirm
   another instructor's booking.
3. The response contains the booking summary, `immutable: true`, and events
   ordered by `createdAt` then id. Each event carries its type,
   `fromStatus`/`toStatus`, note, timestamp and a sanitised actor
   `{ id, name, role }`, or `null` when no account is known (for example a
   system-generated seed event). The password hash is never included.
4. Creation, cancellation, waitlist promotion and settlement already append
   their events inside the same transaction that changes the booking. The
   timeline is written by the business action, not reconstructed from current
   state.
5. Staff append a note with `POST /api/bookings/:id/notes`. Zod trims the text
   and requires 1–1000 characters; the service inserts a `NOTE` event. The route
   is staff-only, so an instructor receives `403`.
6. No route accepts an event id and no service function updates or deletes a
   `BookingEvent`. `PUT`, `PATCH` and `DELETE` attempts fall through to the
   normal `404` handler. The modal has no edit or delete control and states that
   the record is append-only.

## Request path: membership expiry alerts

1. The protected shell wraps the app in an `AlertsProvider`. For a staff user it
   calls `GET /api/alerts/memberships`; an instructor never calls the endpoint
   and would receive `403` if they did. The response feeds both the alerts page
   and the navigation count badge.
2. The service computes "today" as a date-only value in the studio's wall-clock
   calendar and adds seven days. It selects every member whose
   `membershipExpiry` is on or before that window end, which naturally includes
   every already-expired membership. Rows are ordered by expiry date then name,
   so the most urgent alert is first.
3. Each row is classified server-side: a negative day count is `EXPIRED` and
   zero through seven is `EXPIRING`. The client formats the relative sentence
   from the returned day count; it does not recalculate the window against the
   browser clock.
4. Dismissal rows are keyed by `(memberId, expiryDate)` where `expiryDate` is the
   exact membership expiry that was on screen. The list filters out a member only
   when a dismissal exists for the member's current expiry date. A new later
   expiry is a different key, so when that date eventually falls inside the
   seven-day window the alert appears again.
5. Staff dismiss with `POST /api/alerts/memberships/:memberId/dismiss`, sending
   the expiry date they saw. The route is staff-only. The service returns `404`
   for an unknown member, `409 ALERT_CHANGED` when the stored expiry no longer
   matches, and `409 ALERT_NOT_DUE` when the member is outside the window. A
   valid dismissal is upserted, so repeating the same dismissal is harmless, and
   the refreshed count is returned.
6. The navigation item renders the count as a badge only when it is above zero.
   Dismissing on the alerts page refreshes the provider, and saving a member on
   `/members` also refreshes it, so the badge stays in step with expiry edits.
7. The alerts page also links into the member directory for the follow-up action
   of extending a membership. Instructors see neither the nav item nor the page,
   and the server check is the authority.

## Production deployment path

The repository contains a Render Blueprint (`render.yaml`) that defines one free
web service and one free Render Postgres database. It is applied and live at
**https://studiobook-bzjq.onrender.com**; the Blueprint tracks `main`, so pushes
rebuild and reseed the demo.

1. Render builds from the repository root with dev dependencies included (the
   service sets `NODE_ENV=production`, which would otherwise omit Vite and the
   Prisma CLI). It installs all three package trees, builds the SPA with
   `npm --prefix client run build`, then runs `npm --prefix server run
   deploy:build`.
2. `deploy:build` generates the PostgreSQL variant of the Prisma schema from the
   single SQLite source, regenerates the client against that schema, pushes the
   tables with `prisma db push`, and runs the rerunnable seed. The seed dates
   memberships and sessions relative to the build time, so the demo data is
   current on every deploy.
3. `npm --prefix server start` launches Express on the port Render provides.
   Express mounts the API first, then serves `client/dist` with a cache-friendly
   asset policy and an `index.html` fallback for React Router paths. A non-API
   route or a page refresh therefore returns the SPA shell, while an unknown
   `/api` route still returns the JSON `404` envelope.
4. `CLIENT_ORIGIN` defaults to `RENDER_EXTERNAL_URL`, so the same-origin browser
   calls pass CORS without hard-coding the generated `onrender.com` host. Set it
   explicitly only for a custom domain.
5. `JWT_SECRET` is generated by the Blueprint; `DATABASE_URL` is injected from
   the managed database. No secret is stored in the repository, and the
   production guard still refuses the development secret.
6. The health check is `/api/health`. Free web services sleep after inactivity,
   so the first visit can take about a minute; free Render Postgres instances
   also expire after 30 days.

This path is live at **https://studiobook-bzjq.onrender.com**. The public URL
was exercised as both roles: health, staff login, seeded dashboard, booking
search, the alerts badge, a hard refresh on `/bookings`, instructor scoping and
`403`s on staff-only endpoints. Before the Blueprint was applied, the same build
was run against a disposable PostgreSQL 16 container, including alert dismissal
and booking create/cancel with timeline events. Render's free web service sleeps
when idle and its free Postgres expires after 30 days.

## Security notes

- bcrypt cost factor 12; passwords are never logged or returned.
- JWT secret is read from environment variables, must be at least 32 characters,
  and the process refuses to start in production with the development secret.
- Login is rate limited (10 attempts per 15 minutes per IP by default).
- Helmet sets standard security headers; CORS only allows configured origins.
- Role checks are server-side and read from the database, not trusted from the
  token payload.
- Registration always writes `INSTRUCTOR`; the role is not read from the request.
- Google OAuth uses a signed, short-lived `state` JWT and exchanges the code
  server-side. Only verified Google emails are accepted, and the resulting app
  token is returned in a URL fragment rather than a query string or cookie.
  Google secrets live only in environment variables, and Google sign-in is
  reported as unavailable when they are absent.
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
- Recurring generation reuses the schedule-conflict service inside one
  transaction. A clash is a reported skip, not a client-side decision, so the
  report and the stored sessions cannot disagree.
- CSV export is authenticated, staff-only and generated from the database. It
  quotes every cell that needs it and neutralises spreadsheet formulas in text
  fields.
- Dashboard visibility is applied inside every count and group query. An
  instructor sees headline totals, status/class splits and weekly attendance for
  their own sessions only; no endpoint accepts a scope id from the client.
- Dashboard links into the booking search use filters that the booking page
  validates before sending, but the server remains the authority on what the
  viewer may see.
- The booking timeline is scoped like the booking list and is read-only for
  instructors. Notes are staff-only, trimmed and length-limited. The API has no
  update or delete operation for timeline events, so immutability does not
  depend on hiding a button.
- Membership alerts are staff-only, both for reading the expiry list and for
  dismissing. The server recomputes the seven-day window from the studio date;
  the client never decides whether a member is in scope. A dismissal must quote
  the expiry date the staff member saw, which prevents a stale tab from
  suppressing a new alert.

## What was deliberately not built

- **Self-service staff registration.** Instructor accounts can be created from
  the public registration page or a Google sign-in, but the staff role remains
  staff-managed. A public form that could grant studio-wide access would be a
  privilege-escalation hole, not a feature.
- **Google account linking management.** Google sign-in links by verified email
  and does not let a user unlink or choose a different provider. A dedicated
  identities table and link/unlink settings are the next step if that mattered.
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
- Concurrent scheduling requests could both pass the overlap check before
  either writes. Studio staffing is a low-concurrency, one-studio workflow, and
  the check runs inside a write transaction; a database exclusion constraint
  would be the next hardening step. Recorded in `docs/decisions.md`.
