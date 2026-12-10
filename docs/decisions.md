# Decisions

> Real decisions made while building this project. Each entry is updated if the
> decision changes.

## Decision 1 — SQLite locally, generated PostgreSQL schema for deployment

- **Chose:** SQLite for local development and tests, with a single canonical
  Prisma schema. A small script (`server/scripts/prepare-postgres-schema.mjs`)
  copies the schema and swaps the datasource provider to PostgreSQL for
  deployment.
- **Rejected:** Running PostgreSQL locally through Docker Desktop or a full
  PostgreSQL install.
- **Why:** The machine had neither a running Docker daemon nor a PostgreSQL
  server, and installing one was unnecessary risk against a one-day deadline.
  SQLite needs no service, supports the transactions and foreign keys this app
  needs, and the schema is deliberately portable. SQLite's single-writer model
  is acceptable for a demo and is documented as the first thing that would break
  at 100x traffic (`docs/schema.md`).
- **Later reversed:** My first schema used
  `provider = env("DATABASE_PROVIDER")` so one file could target both databases.
  Prisma rejects `env()` in the provider argument (`P1012`). I reversed to a
  literal SQLite provider plus the generated Postgres variant, which keeps the
  models single-source even though the datasource line is duplicated. I also
  switched from `prisma migrate` to `prisma db push` for the same portability
  reason; migration SQL generated for SQLite would not apply to Postgres.

## Decision 2 — Denormalised `Session.bookedCount` as the capacity guard

- **Chose:** Store a seat-holding count on each session and reserve a seat with a
  conditional atomic update (`UPDATE ... SET bookedCount = bookedCount + 1
  WHERE id = ? AND bookedCount < capacity`), inside the same transaction that
  creates the booking.
- **Rejected:** `SELECT ... FOR UPDATE` row locking, serialisable transactions,
  or counting bookings with `COUNT(*)` before inserting.
- **Why:** The booking requirement is explicitly about two people taking the
  last seat at once. A count-then-insert is a classic race. `SELECT FOR UPDATE`
  is the textbook Postgres answer but does not exist in SQLite, which would make
  local and production behave differently. The conditional counter is atomic on
  both databases, is easy to explain, and makes the capacity rule live in the
  database write rather than in JavaScript timing. The trade-off is a derived
  value that must be maintained transactionally; it can be recomputed from
  bookings if it ever drifts.
- **Status:** Implemented in Goal 4. Every booking, cancellation and settlement
  maintains the counter in the same transaction as the status change, and tests
  fire ten simultaneous bookings at a three-seat session to prove exactly three
  become `BOOKED`.

## Decision 3 — JWT in an Authorization header stored in localStorage

- **Chose:** The API returns a signed JWT in the login response; the SPA stores
  it in `localStorage` and Axios sends `Authorization: Bearer <token>`.
- **Rejected:** An httpOnly `Set-Cookie` session cookie.
- **Why:** The deployment plan puts the SPA and API on different hosts (Vercel
  and Render), so cookies would require `SameSite=None; Secure`, precise CORS
  credential settings and CSRF protection. The bearer-token approach is simpler
  to get right within the deadline and works identically in local development
  and deployment. The cost is XSS exposure: any script injection can read the
  token. React escapes rendered text, the app does not inject HTML, and Helmet
  sets API headers, but a production hardening pass would move to httpOnly
  cookies with CSRF protection or short-lived access tokens with refresh
  rotation.
- **Revisit trigger:** any user-supplied rich HTML, or a security review that
  treats XSS as likely rather than hypothetical.

## Decision 4 — bcryptjs instead of native bcrypt or Argon2

- **Chose:** `bcryptjs` with cost factor 12.
- **Rejected:** Native `bcrypt` (node-gyp build) and Argon2 (native addon).
- **Why:** Both satisfy the requirement, but native modules are a common source
  of install failures on Windows and on hosts with different Node ABI versions.
  The deadline leaves no room for a deployment blocked on a compiler. bcryptjs
  is pure JavaScript, is widely used, and cost 12 is a reasonable work factor.
  The password module is isolated so switching to Argon2id later is a one-file
  change plus a rehash-on-login migration.

## Decision 5 — JavaScript on both sides with Zod at the boundaries

- **Chose:** ES-module JavaScript for the Express API and JSX for React, with Zod
  schemas validating every request body and query.
- **Rejected:** TypeScript with a compile step.
- **Why:** This is a solo, one-day build. TypeScript would improve refactoring
  safety on a long-lived codebase, but here it would spend time on build
  configuration and type gymnastics rather than the ten functional goals.
  Runtime validation is what protects the API regardless of types. The trade-off
  is that response shapes are not statically checked; the service layer is kept
  small and each controller returns one explicit shape to limit the risk. If the
  project continued, adding TypeScript would be the first structural change.

## Decision 6 — Reload the user and role from the database on every request

- **Chose:** `requireAuth` verifies the JWT signature and then fetches the user
  by id before authorising.
- **Rejected:** Trusting the `role` claim inside the token for the token's whole
  lifetime.
- **Why:** A token minted before a role change or account deletion would
  otherwise keep its old privileges until expiry. The extra primary-key lookup
  is cheap and makes revocation-on-role-change immediate. A test covers the case
  of an instructor being promoted in the database while holding an old token.
  The stateless JWT still cannot be revoked on logout; that is the separate
  trade-off above.

## Decision 7 — One API client, Context for session state, no Redux

- **Chose:** A single Axios instance with request/response interceptors, plus
  small React contexts for auth and toasts.
- **Rejected:** Redux Toolkit, React Query, or per-page fetch wrappers.
- **Why:** Authentication is the only truly global state at this stage, and the
  data is page-scoped. Context plus a shared client keeps the dependency graph
  small and makes the request path obvious to a reviewer. React Query would
  become attractive once booking lists and dashboards add caching and
  invalidation; it was not needed for this milestone.

## Decision 8 — Archive as a soft flag, not deletion

- **Chose:** `Class.archived` + `archivedAt`, with explicit archive/restore
  endpoints. Default list queries filter archived rows; staff can request
  `archived` or `all`.
- **Rejected:** Hard delete, or a separate `archived_classes` table.
- **Why:** The brief requires archive to hide a class without destroying its
  sessions or bookings. A flag keeps foreign keys intact and is reversible in
  one update. A separate table would move rows around and complicate history.
  The test suite creates a session and booking, archives the class, and asserts
  both still exist. The trade-off is that every future class query must remember
  to filter, so the filter lives in the service rather than in controllers.

## Decision 9 — Class reads are staff-only for now

- **Chose:** Require `STAFF` for every `/api/classes` endpoint, including the
  list and single-class reads.
- **Rejected:** Allowing instructors to browse all classes (or archived classes).
- **Why:** Goal 2 names class management as a staff responsibility, and the
  instructor brief is deliberately narrow: they may see sessions where they are
  assigned, not the studio's whole catalogue. Letting instructors browse classes
  would leak information outside that rule. When instructor session views are
  built in Goals 3–5, those responses will embed the class summary they need, so
  there is still no reason to open the class endpoints. If the product later wants
  a read-only class catalogue for instructors, the authorisation guard changes
  without touching the service.

## Decision 10 — Schedule sessions in studio wall-clock time, not UTC instants

- **Chose:** `Session.date` as a date-only value at 00:00 UTC plus
  `Session.startTime` as an `"HH:mm"` string. The pair is rendered and compared
  as studio time (UTC for this project).
- **Rejected:** A single UTC `DateTime` for the start, or an ISO timestamp with
  an offset.
- **Why:** A studio schedule is wall-clock language: "Tuesday at 18:30". Storing
  an instant and formatting it in the viewer's browser would show a different day
  or time to a remote staff member or instructor. The pair keeps the calendar
  stable and makes the CSV and dashboard agree with the printed timetable. The
  service converts the pair to instants only when comparing intervals or `now`.
  The limitation is that the studio timezone is fixed and DST is not modelled;
  that is acceptable for one studio but would need a studio timezone column and a
  timezone-aware library for a multi-city product.

## Decision 11 — Conflict detection in the service, not a database constraint

- **Chose:** A Prisma interactive transaction that loads sessions in the
  adjacent dates sharing the room or instructor, compares intervals, and then
  writes. Exact touching times are allowed; only real overlap is rejected.
- **Rejected:** A database exclusion constraint (PostgreSQL `EXCLUDE USING gist`
  on a time range), or no conflict detection at all.
- **Why:** The portability goal rules out a PostgreSQL-only exclusion constraint,
  and SQLite has no equivalent. Validating in the service keeps local and
  production behaviour identical, produces useful error messages naming the
  clashing room or instructor, and is covered by tests. The trade-off is a
  check-then-write: two simultaneous requests could both pass the check before
  either commits. The check runs inside a write transaction, which serialises
  writers in SQLite and narrows the window in Postgres, and scheduling is a
  low-concurrency staff action. If this became a real risk, the correct fix is a
  Postgres exclusion constraint (or an advisory lock per room/instructor), not a
  more elaborate JavaScript retry.

## Decision 12 — Sessions are staff-only until the instructor view exists

- **Chose:** Require `STAFF` for every `/api/sessions` and `/api/rooms` endpoint
  in this milestone.
- **Rejected:** Opening a read-only session list to instructors now.
- **Why:** Goal 5 defines the instructor rule precisely: only sessions where they
  are primary or co-instructor, and no write access. Building a temporary
  "all sessions" instructor view would violate that rule and then have to be
  replaced. Staff can therefore schedule and edit sessions today, while
  instructor-scoped reads arrive with co-instructor support. The class detail
  page is staff-only for the same reason: it is the scheduling surface, not an
  instructor timetable.
- **Updated in Goal 5:** The scoped read now exists as `GET /api/sessions/mine`,
  declared before the staff guard and restricted to `INSTRUCTOR`. It returns
  only sessions where the caller is primary or a co-instructor. Every other
  session, room and class endpoint remains staff-only.

## Decision 13 — One explicit booking state machine, enforced server-side

- **Chose:** Five statuses with a small set of allowed moves:
  - `BOOKED` and `WAITLISTED` are created only by the booking endpoint.
  - `BOOKED` → `CANCELLED` before the session starts, and
    `WAITLISTED` → `CANCELLED` any time.
  - `BOOKED` → `ATTENDED` or `NO_SHOW` only after the session start.
  - Every other move returns `409 INVALID_TRANSITION` with a sentence naming the
    current status and why the move is refused.
- **Rejected:** Letting the client post a target status, or allowing staff to edit
  a booking row directly.
- **Why:** The brief says any other move must be rejected with an explanation.
  Encoding the allowed moves in one service function means the UI, the tests and
  the API cannot disagree. Settlement after the start is what makes attendance
  history meaningful, and blocking cancellation after the start avoids a booked
  seat silently disappearing from the attendance report. Each move appends a
  `BookingEvent` with the actor; Goal 9 exposes those events as the booking
  timeline.
- **Trade-off:** A waitlisted booking on a past session stays waitlisted; there is
  no automatic cleanup. The brief only defines settlement for `Booked`, and
  cancelling the waitlist entry remains possible. A production system would
  expire stale waitlist rows in a scheduled job.

## Decision 14 — Booking, members and settlement are staff surfaces

- **Chose:** `/api/members` and `/api/bookings` require `STAFF`. Booking is
  performed from a session's row on the class detail page rather than from a
  standalone "new booking" form.
- **Rejected:** Member self-service booking, or an instructor-facing booking
  screen in this milestone.
- **Why:** The brief describes studio staff managing bookings and attendance;
  members are records, not authenticated users. Goal 5 adds the instructor's own
  session list with read-only member names where the instructor teaches, which is
  narrower than opening the whole member directory. The session-scoped modal also
  makes capacity and the FIFO waitlist visible in context, and it keeps the first
  booking UI small enough to test thoroughly.
- **Trade-off:** Staff cannot yet search bookings across sessions; Goal 6
  replaces the single-session filter with server-side search, sort and pagination.

## Decision 15 — Co-instructors as a junction, with identity derived from the token

- **Chose:** Keep exactly one `primaryInstructorId` on `Session` and store any
  number of co-instructors in a `SessionInstructor` junction with
  `UNIQUE(sessionId, instructorId)`. Staff add and remove assignments;
  `GET /api/sessions/mine` uses the authenticated user id from the token and
  returns sessions matching either relation.
- **Rejected:** Modelling every instructor in one junction with an `isPrimary`
  flag, or letting the client pass an `instructorId` to the timetable endpoint.
- **Why:** The brief distinguishes the primary instructor from co-instructors:
  the primary is mandatory and is displayed and conflict-checked on the session
  itself, while co-instructors are optional extras. Keeping the primary as a
  foreign key preserves those rules and makes the many-to-many table exactly
  what it claims to be. Scoping the timetable from the token means a forged
  request cannot read another instructor's schedule; tests assert the list
  contains only the caller's primary and co-taught sessions.
- **Trade-off:** A staff member cannot use `/my-sessions` (403) and must use the
  full schedule; that is intentional separation, not a missing feature. Conflict
  detection still considers only the primary instructor, which matches the
  scheduling brief: co-instructors are an assignment, not a second booking of
  the instructor's time. If co-teaching should block double-booking later, the
  overlap query must include the junction.

## Decision 16 — One server-side booking list, scoped in the query

- **Chose:** Extend `GET /api/bookings` with optional `search`, `classId`,
  `sessionId`, `status`, `sort`, `direction`, `page` and `pageSize`, and return
  `bookings`, `pagination` and the applied filters. Staff see every session; an
  instructor is constrained in the same query to sessions where they are primary
  or a co-instructor. Add `GET /api/bookings/options` for scoped filter choices.
- **Rejected:** Separate staff and instructor endpoints, client-side filtering,
  or accepting an `instructorId` from the client.
- **Why:** The brief requires search, filters, sorting and pagination on the
  server, not in the browser. A single endpoint keeps one source of truth and
  lets the total count reflect the same scope as the rows. Deriving the scope
  from the verified token means a crafted `sessionId` or `classId` cannot widen
  the result. Scoping the options endpoint too prevents the dropdowns from
  leaking the existence of other sessions.
- **Trade-off:** A staff request for an unknown session still returns `404`, but
  an instructor requesting a real session they do not teach gets an empty `200`
  page rather than `404`, so the response does not confirm the session exists.
  Status sorting is alphabetical (`ATTENDED`, `BOOKED`, `CANCELLED`, `NO_SHOW`,
  `WAITLISTED`) rather than a custom business order. Pages beyond the last are
  clamped to the last page instead of returning an empty page.

## Decision 17 — Case-insensitive search without breaking SQLite/Postgres portability

- **Chose:** Use Prisma `contains` over member name and email, and add
  `mode: 'insensitive'` only when `DATABASE_PROVIDER=postgresql`.
- **Rejected:** Lowercasing persisted copy columns just for search, raw SQL
  branches per provider, or accepting case-sensitive search on SQLite.
- **Why:** Prisma rejects the `mode` argument on SQLite, while SQLite's `LIKE` is
  already case-insensitive for ASCII. PostgreSQL is case-sensitive by default and
  needs the explicit mode. Adding it conditionally keeps one query and lets the
  tests assert case-insensitive matching locally (`alice` finds `Alice Smith`,
  `EXAMPLE.ORG` finds `bob@example.org`).
- **Trade-off:** The PostgreSQL branch relies on `DATABASE_PROVIDER` being set to
  `postgresql` in the deployment environment, which is already part of the
  deployment checklist. Unicode case folding can still differ between the two
  engines; names with unusual scripts are matched using each engine's rules.

## Decision 18 — Recurring generation is a synchronous batch with a per-date report

- **Chose:** `POST /api/sessions/recurring` takes one class, instructor, room,
  start time, an inclusive date range and a set of weekdays (`0`–`6`, matching
  `getUTCDay()`). It runs in one transaction, expands the pattern into ordinary
  sessions, and returns `{ created, skipped, summary }`. A room or instructor
  clash is caught with the same `assertNoScheduleConflicts` used by manual
  scheduling and recorded as a skipped date instead of failing the whole batch.
  A same-class/date/start-time occurrence is reported as `DUPLICATE`.
- **Rejected:** A stored recurring-template table plus a scheduler worker, a
  client-side loop that posts one session at a time, and aborting the entire
  batch on the first clash.
- **Why:** The brief asks for a bulk action whose result reports created and
  skipped sessions with reasons. Reusing the manual conflict service guarantees
  the rules cannot diverge, and keeping the report server-generated means the UI
  cannot claim a session exists when it does not. Reporting duplicates makes a
  repeated run idempotent, which is important when staff retry after a network
  error. Ordinary `Session` rows mean bookings, capacity, co-instructors and CSV
  need no special case for generated occurrences.
- **Trade-off:** The transaction is bounded by validation to 366 days, and the
  per-candidate loop performs a duplicate lookup plus an overlap lookup. This is
  intentionally not a background job; patterns spanning years would need one.
  The `DUPLICATE` rule is per class/date/start time, so two different classes may
  still be scheduled at the same time in different rooms, as intended.

## Decision 19 — Attendance CSV is generated on demand, escaped and staff-only

- **Chose:** `GET /api/sessions/:id/attendance.csv` builds the file from the
  current session and booking rows, sets an attachment filename, and returns
  every booking (all statuses) with member name, email, status and timestamps.
  Cells are quoted when needed and text beginning with `=`, `+`, `-` or `@` is
  prefixed with an apostrophe. The route is staff-only, matching the booking and
  settlement surfaces.
- **Rejected:** Storing export files, a background export queue, exporting only
  `BOOKED`/settled rows, and handing the browser an unauthenticated download URL.
- **Why:** "Every booking with its member and final status" means the export is
  the complete session record, not just the current seat holders. Generating it
  from live data keeps it from drifting and avoids storage or cleanup. The
  download must be authenticated, so the client fetches a blob through Axios and
  triggers the save itself rather than using a plain link. Formula neutralisation
  prevents a member name from executing when staff open the file in Excel.
- **Trade-off:** The export can be large for a session with a long booking
  history because it is produced in one response. The file is not reproducible
  byte-for-byte later if bookings change, which is acceptable because the
  immutable booking-event timeline in Goal 9 is the audit record, not the CSV.
  Instructors cannot download attendance under this decision; they also cannot
  settle bookings, so the export stays with the role that owns attendance.

## Decision 20 — One server-side dashboard with explicit metric definitions

- **Chose:** `GET /api/dashboard` returns the four headline numbers, a
  status/class breakdown and eight weekly attendance buckets, all computed from
  the database in one request. Staff see the studio; an instructor is scoped to
  sessions they lead or co-teach using the same helper as the booking list.
  Definitions are fixed: sessions today means sessions dated today; bookings
  made today means rows whose `bookedAt` falls today regardless of current
  status; no-shows this week means `NO_SHOW` bookings on sessions in the current
  Monday–Sunday UTC week; waitlisted members counts distinct members with a
  `WAITLISTED` booking. Status and class breakdowns cover all visible bookings.
  Weekly attendance includes the current week plus the seven before it and
  tracks attended, no-show and cancelled rows.
- **Rejected:** Separate staff and instructor endpoints, client-side aggregation,
  a cached report table, and silently counting the same member once per waitlist
  row.
- **Why:** "Bookings made today" is naturally about creation time, not whether the
  booking is still booked, so counting current status would lose history. Making
  membership distinct avoids inflating the number when one member waits on two
  sessions. Deriving the scope from the token means an instructor cannot request
  another instructor's numbers by changing a query parameter, and sharing the
  booking-list visibility helper keeps the two surfaces consistent. Computing on
  demand means the landing view never shows a stale cached total.
- **Trade-off:** Every dashboard load runs several aggregate queries. That is
  comfortably cheap for one studio and keeps the implementation simple; a
  multi-year, multi-studio deployment would want summary tables or scheduled
  rollups. Weeks are Monday-based UTC because the studio timezone is UTC (Decision
  10), so a browser in another timezone still sees the studio's reporting week
  rather than its own.

## Decision 21 — A dependency-free chart and deep links into the booking list

- **Chose:** Render the eight-week attendance trend as stacked flex bars with
  Tailwind classes and expose each week's counts in the element title. The four
  stat cards and class rows link into `/bookings` with `?status=` or
  `?classId=` filters. No charting package was added.
- **Rejected:** Adding Recharts/Chart.js, a hand-rolled SVG chart, and leaving the
  dashboard tiles as dead numbers.
- **Why:** The chart only needs eight stacked columns; a library would add bundle
  weight and API surface for a single small visual. Plain layout elements match
  the rest of the design system, work at every breakpoint and stay readable to
  screen readers through the labelled chart region. Deep links turn the headline
  numbers into a starting point for the task the viewer is about to do, and the
  booking page validates the filter before sending it so a hand-edited URL
  cannot inject an unsupported status.
- **Trade-off:** The chart has native hover titles rather than custom tooltips,
  and it is not interactive (no click-to-filter per week). If weekly drill-down
  becomes important, the same API data already supports a richer chart without a
  server change.

## Decision 22 — The booking timeline is append-only by construction

- **Chose:** Every booking action writes a `BookingEvent` inside the same
  transaction that changes the booking: `CREATED` on insert, `STATUS_CHANGED`
  with old and new status for cancellation, waitlist promotion and settlement,
  and `NOTE` for staff comments. `GET /api/bookings/:id/history` returns the
  booking and its events ordered by time. The API registers no update or delete
  operation for events and no route accepts an event id, so `PUT`, `PATCH` and
  `DELETE` attempts fall through to `404`. The modal states that the record is
  append-only and offers no editing control.
- **Rejected:** Reconstructing history from current booking fields, storing the
  timeline as JSON on the booking row, soft-deleting events, and adding an
  "edit note" or "delete event" endpoint for staff convenience.
- **Why:** The requirement explicitly includes studio staff in "nothing can be
  edited or deleted", so an administrative edit path would violate the feature
  even if it were hidden from instructors. Writing the event in the booking
  transaction means the timeline cannot miss an action or disagree with the
  booking's current state. Deriving the timeline from `bookedAt`, `cancelledAt`
  and `settledAt` would lose actor attribution and every intermediate change,
  such as a waitlist promotion.
- **Trade-off:** A note cannot be corrected after it is saved; a mistaken note
  must be followed by a clarifying note. Immutability is enforced by the
  application layer rather than a database trigger, because the schema is kept
  portable between SQLite and PostgreSQL. Tests assert that no mutation route
  exists and that the row set is unchanged after every attempted method. A
  production database should also revoke `UPDATE`/`DELETE` on `BookingEvent` from
  the application role.

## Decision 23 — Timeline reads follow booking visibility; notes are staff-only

- **Chose:** `GET /api/bookings/:id/history` uses the same
  `sessionVisibilityWhere` helper as the booking list and dashboard. Staff read
  any booking; an instructor reads bookings only on sessions they lead or
  co-teach. A hidden booking returns the same `404` as a missing one. Adding a
  note is a staff-only `POST`, validated and trimmed to 1–1000 characters.
- **Rejected:** A separate instructor timeline endpoint, exposing the timeline
  through the booking list payload, and allowing instructors to annotate.
- **Why:** Reusing the scoping helper prevents a new surface from becoming a way
  to discover another instructor's bookings. Returning `404` rather than `403`
  for a hidden booking avoids confirming that it exists. Notes are studio
  administration, matching the other staff-only booking mutations (cancel,
  settle, create); read access for instructors matches the existing booking
  search. The actor is resolved from the verified token, never from the request
  body, so a caller cannot attribute a note to someone else.
- **Trade-off:** Instructors cannot leave contextual notes even though they may
  know the member best. If that changes, a separate instructor-note permission
  and an audit distinction would be needed rather than relaxing the staff route.
  Timeline reads return every event for one booking in a single response; a
  booking with an unusually long history would need pagination, but a single
  booking's event count is naturally small.

## Decision 24 — Membership alerts are date-keyed and computed on the server

- **Chose:** A staff-only `GET /api/alerts/memberships` returns every member whose
  `membershipExpiry` is on or before `today + 7 days`, including memberships that
  expired in the past. The day count is classified server-side as `EXPIRED` or
  `EXPIRING`, and the response drives both the alerts page and the navigation
  count badge. Staff dismiss with a `POST` that includes the expiry date the
  client displayed. Dismissals are stored with a unique `(memberId, expiryDate)`
  key and filtered out only while the member's current expiry matches. A stale
  date returns `409 ALERT_CHANGED`; a member outside the window returns
  `409 ALERT_NOT_DUE`; repeating a valid dismissal is an idempotent upsert.
- **Rejected:** A boolean `alertDismissed` flag on `Member`, client-side window
  filtering, per-staff dismissal lists, auto-clearing expired alerts without a
  dismissal, and trusting the browser's clock for "today".
- **Why:** The brief requires a dismissed alert to return if staff set a new,
  later expiry that later falls within seven days. A date-keyed dismissal gets
  that behaviour for free: the old dismissal refers to a date that no longer
  exists. Sending the seen date prevents a stale tab from suppressing a newer
  alert, and recomputing the window on the server keeps one definition of "today"
  (the studio's UTC calendar, consistent with sessions) across browsers. Staff
  only is consistent with the member directory, which already treats expiry as
  staff data.
- **Trade-off:** The dismissal is a single studio-wide decision, not a personal
  inbox, and the row keeps only the latest dismissing staff member. An open alerts
  page does not roll over at midnight until it refreshes. Expired memberships
  keep alerting until dismissed or edited, which is intentional but means the
  badge can stay non-zero for a long time if staff ignore it. At much larger scale
  the window query would want a materialised "expiring soon" set; at one studio,
  the indexed `membershipExpiry` scan is cheap.

## Decision 25 — One service serves the API and SPA, on Render with managed Postgres

- **Chose:** A single production web service. Express keeps `/api` first, then
  serves the built `client/dist` files and falls back to `index.html` for
  client-side routes. `render.yaml` defines one free Node web service and one
  free Render Postgres database. The build installs dev dependencies explicitly,
  builds the SPA, generates the PostgreSQL Prisma client from the canonical
  SQLite schema, pushes the schema and reruns the seed. `CLIENT_ORIGIN` defaults
  to `RENDER_EXTERNAL_URL` so same-origin CORS works without hard-coding a host.
- **Rejected:** A separate static host (Vercel) plus a Render API, with
  `VITE_API_URL` pointing at the API. Also rejected: keeping SQLite on an
  ephemeral Render disk, committing a second hand-maintained Postgres schema,
  hard-coding the generated `onrender.com` URL, and adding a Dockerfile that I
  could not run in the target environment.
- **Why:** The brief requires a live URL, not a particular topology. One service
  needs one host account, one origin and one deploy; there is no cross-origin
  cookie/CORS surface and no second build pipeline to keep in sync. Generating
  the Postgres schema from the SQLite source keeps the model definitions
  single-source, and seeding at build time means the demo is populated and its
  relative dates are fresh. Serving the SPA from Express is a small amount of
  code (`existsSync` guard, static middleware, SPA fallback) and leaves
  development and tests untouched because it only runs when `NODE_ENV` is
  `production`.
- **Verification:** The Blueprint was applied from the public repository on the
  live Render account and reached **Live** at
  https://studiobook-bzjq.onrender.com. The deploy build pushed and seeded
  PostgreSQL 18. Health, staff login, the seeded dashboard, search, the alerts
  badge, a hard refresh on `/bookings`, instructor scoping and staff-only `403`s
  were all checked on the public URL. Earlier, the same build was run against a
  disposable PostgreSQL 16 container, including idempotent alert dismissal and
  booking create/cancel with timeline events.
- **Trade-off:** A single free instance cannot scale horizontally, and the free
  Render Postgres instance expires after 30 days. Free web services sleep, so the
  first request may take about a minute. Seeding on every deploy is right for a
  demo but wrong for real data; a production system would use migrations and a
  one-time seed. These limits are restated in `SUBMISSION.md`.

## Decision 26 — Public registration creates instructors only

- **Chose:** A `/register` page and `POST /api/auth/register` that accept name,
  email and password, always write the `INSTRUCTOR` role, and return a JWT so the
  new account can start immediately. A supplied `role` field is ignored, a
  duplicate email returns `409 EMAIL_IN_USE`, and registration has its own rate
  limiter.
- **Rejected:** Letting the form choose between staff and instructor; creating
  staff accounts from a public form; sending a verification email (no mail
  provider); and leaving the app sign-in-only.
- **Why:** A public form that can mint a staff account would defeat the entire
  authorisation model: staff can see every member, booking and membership
  expiry. Instructor accounts are the lower-privilege role and see only sessions
  they teach, so self-onboarding is safe even before staff assign work. Returning
  a token makes the happy path one step, and reusing the existing bcrypt and JWT
  code keeps one auth mechanism.
- **Verification:** Eight API tests cover the happy path, login with the new
  password, email normalisation, duplicate rejection, short/invalid input and an
  attempted `role: 'STAFF'` escalation. The browser flow was exercised locally:
  the form created an instructor, landed on the scoped dashboard, and the same
  account could sign out and back in.
- **Trade-off:** Anyone can create an instructor account that has no sessions
  until staff assign them. That is intentional, but a real studio would want
  email verification or an invite step before the account appears in staff
  planning screens. The account model still has no email-verification state.

## Decision 27 — Google sign-in is optional, server-configured, and links by verified email

- **Chose:** A standard OAuth 2.0 authorization-code flow with the exchange done
  server-side. `GET /api/auth/providers` tells the browser whether Google is
  configured. `GET /api/auth/google` redirects with a signed 10-minute state JWT;
  the callback verifies it, exchanges the code, requires a verified Google email,
  matches an existing user by email, or creates an instructor. The app token is
  returned to `/auth/callback` in the URL fragment. `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET` and an optional `GOOGLE_REDIRECT_URI` live in environment
  variables.
- **Rejected:** Embedding a client secret or access token in the browser; trusting
  an email from the client; adding a separate `GoogleAccount` table and migration
  for a feature that may not be enabled; auto-creating staff; and showing a button
  that fails only after a click.
- **Why:** The brief is a studio operations app, not an OAuth provider, so Google
  is additive. Server-side exchange keeps the secret off the client, the signed
  stateless state avoids a session store, and the fragment keeps the JWT out of
  access logs. Matching on a Google-verified email is the same identity rule most
  consumer apps use, and it lets an existing instructor keep their sessions and
  history when they switch sign-in method.
- **Verification:** Tests cover the state round-trip and tamper rejection, the
  unconfigured redirect, incomplete callbacks, an existing staff account keeping
  its role, a new verified email becoming an instructor, an unverified email
  being rejected, and a failed code exchange. The UI was checked with Google
  unconfigured: the button is disabled and the page explains why instead of
  dead-ending. A real Google consent screen cannot be exercised without the
  owner's OAuth client, so that leg is configuration-gated rather than claimed.
- **Trade-off:** Google is disabled on the live demo until the owner creates an
  OAuth client and adds the two environment variables in Render. Sign-in is
  linked by email rather than by a stored Google subject id, so changing a
  Google account's email would require the new email to match the studio account.
  No unlink/manage-identities UI exists. If Google sign-in becomes central, the
  next step is an identities table keyed by provider subject plus account
  linking settings.

