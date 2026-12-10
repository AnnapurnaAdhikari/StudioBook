# AI prompts

This project was built in an AI-assisted session (DeepSeek V4.1 Flash Free in
OpenCode). The full initial brief is in the conversation transcript; the key
constraints are quoted below rather than retyped from memory. Entries are added
in chronological order and grouped by objective.

## Phase 0 — inspect, choose a stack, scaffold, implement Goal 1

### Prompt

The user supplied one long instruction message. Verbatim excerpts that shaped
the work:

> "You must complete them in the exact order in which they appear." …
> "Never start two goals in the same execution." …
> "You may create database structures or shared utilities needed for future
> goals, but do not implement their business functionality before their
> designated goal." …
> "First complete PROJECT SETUP (Phase 0). Then implement Goal 1. Test Goal 1
> thoroughly. Fix all issues related to Goal 1. Update the relevant
> documentation. Make a meaningful Git commit." …
> "If PostgreSQL is not readily available, select an alternative relational
> database that supports transactions and appropriate locking." …
> "Test that an instructor cannot access staff-only endpoints even through
> direct API requests." …
> "Never fabricate test results." …
> "STOP AFTER GOAL 1 AND WAIT FOR MY NEXT COMMAND."

The preferred stack in the prompt was React + Vite + Tailwind, Express,
PostgreSQL, Prisma, JWT, bcrypt/Argon2, Axios and React Router. I kept that stack
except the database, because inspection found no PostgreSQL server and no
running Docker daemon.

### What I got

- A full Prisma schema covering all ten goals' entities (users, rooms, classes,
  sessions, co-instructors, members, bookings, booking events, alert dismissals).
- Express app with env validation, security middleware, a consistent error
  envelope, JWT auth, bcrypt hashing, staff-only account endpoints, seeding, and
  a Vitest/Supertest suite.
- React shell with a role-aware sidebar, login page, dashboard placeholder,
  staff account management screen, toasts, loading/empty/error states and
  protected routes.

### What I corrected

1. **Prisma rejected the provider environment variable.** The first schema used
   `provider = env("DATABASE_PROVIDER")` to target SQLite and Postgres from one
   file. `prisma db push` failed with `P1012: A datasource must not use the
   env() function in the provider argument.` I changed the canonical schema to a
   literal SQLite provider and added a script that generates
   `schema.postgres.prisma` by swapping that one line for deployment. This is
   recorded as a reversed decision in `docs/decisions.md`.
2. **The dev server died after 30 seconds.** I started `npm run dev` as a
   background shell with a 30-second timeout; the harness terminated it and the
   browser saw a 502 from Vite's proxy. Restarting it with no timeout fixed the
   environment; no application code was at fault.
3. **A placeholder in `RoleGuard` returned an empty `<Link>` for signed-out
   users.** I replaced it with `<Navigate to="/login" replace />` so a
   signed-out user cannot be left on a blank route.
4. **Unused icon import in the login page.** Removed before the production build
   to keep the build output clean.
5. **Browser accessibility snapshots came back truncated.** Rather than assume
   the page was broken, I inspected the DOM with `evaluate` (2 inputs, 3 buttons,
   912px viewport), took screenshots, and exercised the flow through DOM events.
   The UI was correct; this was a browser-tool limitation, not an app bug.

## Goal 1 verification prompts used internally

These were the checklists I applied while testing, derived directly from the
brief:

- "Instructor cannot access staff-only endpoints even through direct API
  requests." → tested both with Supertest and with a live HTTP request using a
  real instructor token; both returned `403 FORBIDDEN`.
- "Test both successful and unsuccessful scenarios." → 17 backend tests covering
  valid login, wrong password, unknown email, malformed input, missing/tampered
  tokens, deleted user, duplicate email, invalid role escalation, short password,
  stale role claim, and the happy path.

## Goal 2 — classes

### Prompt

The user replied `next` per the required workflow, meaning Goal 2 only. The
governing requirement came from the original brief:

> "Studio staff create classes with a title, a description, a discipline, a
> default duration, and a default capacity, and can edit them later. Classes can
> be archived and restored. Archiving hides a class from the default views
> without destroying its sessions or bookings."

My self-imposed constraints were: staff-only on the server, an explicit archived
filter, no session functionality yet (that is Goal 3), and a test that proves
archiving leaves sessions and bookings untouched.

### What I got

- `class.service.js`, controller, routes and Zod validation.
- 11 backend tests, including archive preservation using directly-created
  session and booking rows.
- A Classes page with active/archived/all filters, create/edit modal, archive
  confirmation, restore, loading/empty/error states, and toasts.
- Five seeded demo classes so the screen is not empty.

### What I corrected

1. **A browser test step failed with "Cannot read properties of undefined".**
   The wait for "Evening Salsa" after switching to the Archived filter matched the
   still-visible success toast, so the script looked for the table row before the
   filtered response rendered. I changed the wait to the Restore button, which
   only exists in the rendered archived row. The application was correct; the
   test sequencing was not.
2. **Formatting slip in the success toast call** (`notify.success(..., )`) was
   cleaned up before the production build.
3. **Scope decision:** instructors were blocked from class *reads* as well as
   writes, not just management. This keeps their surface to assigned sessions
   only; recorded as Decision 9. If a later goal needs instructor-facing class
   metadata, it will be embedded in the session response rather than opening the
   class endpoints.

## Goal 3 — sessions inside classes

### Prompt

The user replied `next`, so this execution covered Goal 3 only. The governing
requirement:

> "Every session belongs to exactly one class and carries a date, a start time, a
> primary instructor, a room, a duration, and a capacity — the duration and
> capacity each default from the class but can be changed per session. Sessions
> can be created, edited, and deleted by studio staff. Opening a class shows its
> sessions."

Self-imposed constraints: staff-only enforcement on the server, duration and
capacity copied from class defaults only when omitted, conflict detection for
room and instructor overlaps, refusal to delete sessions with booking history,
and no booking functionality (that is Goal 4).

### What I got

- `room.service.js`/routes and `session.service.js`/controller/routes with Zod
  validation.
- 15 backend tests covering rooms, defaults and overrides, invalid dates and
  times, midnight crossing, archived classes, room/instructor conflicts,
  touching intervals, chronological listing, editing, deletion rules, and
  instructor denial.
- A class detail page at `/classes/:id` with class metadata, session table,
  schedule/edit modal, delete confirmation, and archive/restore controls.
- A Rooms page so scheduling is usable without touching the database.
- A seeded week of 11 demo sessions across three rooms and three instructors.

### What I corrected

1. **The class detail header read "33 upcoming" for three sessions.** The count
   and the "3 upcoming" span rendered adjacent with no whitespace, so `innerText`
   concatenated them. Added an explicit space; the visible layout was already
   spaced by a margin, but the DOM text and screen-reader output were wrong.
2. **A browser wait raced a modal unmount.** After saving a new session the modal
   closed immediately, so waiting for the "Sessions cannot overlap" hint to
   disappear timed out even though the save succeeded. I verified the row and
   error state directly instead of treating the timeout as a product failure; the
   earlier flow was correct.
3. **Initial session tests mixed validation failures with lookup failures.**
   Treating a missing class (`404`), a non-instructor (`422 INVALID_INSTRUCTOR`)
   and a missing room (`422 INVALID_ROOM`) as generic `422 VALIDATION_ERROR` made
   the assertions wrong. Split into distinct cases so each code is asserted.
4. **Seed dates were initially written as fixed calendar dates.** Replaced with
   offsets from the seed run so the demo always has sessions in the coming week;
   sessions are keyed by class/date/time to stay idempotent.
5. **Rejected a fast path of skipping transaction use.** Conflicts and defaults
   are read and written in one interactive transaction so a half-validated
   session cannot be committed. Recorded the remaining check-then-write race in
   Decision 11 rather than pretending it is impossible.

## Goal 4 — booking lifecycle and business rules

### Prompt

The user replied `next`, so this execution covered Goal 4 only. The governing
requirement:

> "Each booking is for a member — tracked with a name, an email, and a membership
> expiry date — attending one class session, and succeeds directly to Booked if
> the session has capacity remaining or is placed as Waitlisted if the session is
> full. A member whose membership expiry date has passed cannot create a new
> booking. A Booked or Waitlisted booking can be marked Cancelled; cancelling a
> Booked booking automatically promotes the earliest Waitlisted booking on that
> session to Booked. Once the session's scheduled time has passed, a Booked
> booking is settled as Attended or No Show. Any other move must be rejected by
> the server with a message explaining why."

Self-imposed constraints: staff-only members and bookings, atomic capacity with
the Phase 0 `bookedCount` design, every transition in a transaction with a
`BookingEvent`, readable rejection messages naming the member and current status,
and no cross-session booking search (that is Goal 6).

### What I got

- `member.service.js`/controller/routes for staff list, create, view and update,
  with normalised emails and a friendly duplicate-email `409`.
- `booking.service.js` for create, list-by-session, cancel and settle. Capacity
  is reserved with a conditional `updateMany`; waitlist promotion is FIFO by
  `bookedAt` then id; settlement requires the session start to have passed.
- 18 backend tests across members, creation, concurrency, cancellation/promotion,
  settlement, listing and staff-only enforcement. Ten simultaneous bookings into
  three seats produce exactly three `BOOKED` and seven `WAITLISTED` rows.
- A Members page with create/edit and expired badges, and a session-scoped
  Bookings modal on the class detail page with summary counts, member booking,
  cancellation, promotion feedback, and attendance buttons.
- Seeded members (including one expired) and four demo bookings on the first
  upcoming session, with `bookedCount` recomputed from the rows.

### What I corrected

1. **Member creation returned `500`, then the wrong duplicate message.** Zod
   validated `YYYY-MM-DD`, but Prisma needs a `Date`, so the service now converts
   the expiry before writing. The first fix relied on catching Prisma `P2002`;
   that mapping was fixed to pre-check the normalised email so a duplicate always
   returns `409 MEMBER_EMAIL_IN_USE` with a useful sentence.
2. **Settlement message read "This booking is attended".** The status label for
   `ATTENDED` is "attended", which produced an awkward sentence. Inserted
   "already" so refusals read naturally ("This booking is already attended").
3. **A duplicate `fetchSession` export broke the production build.** The function
   already existed in `client/src/api/sessions.js`; the duplicate was removed.
   The build then passed.
4. **Browser waits again raced a React refresh.** After booking, the row and
   summary updated a moment after the await resolved, so the first DOM read
   looked empty. Re-reading the same dialog showed `5 / 12` and the new row.
   Two more waits matched helper copy or select options instead of table rows; I
   switched to reading the modal state directly. The API responses were correct
   throughout.
5. **Deliberate test fixture choice:** settlement tests create a session in the
   past through the API, because the brief only requires settlement after the
   start. This leaves a documented limitation: bookings can still be created for
   a past session, and waitlisted rows on past sessions are not auto-expired
   (Decision 13).

## Goal 5 — co-instructors

### Prompt

The user replied `next`, so this execution covered Goal 5 only. The governing
requirement:

> "A session has one primary instructor, but any number of other instructors can
> be added to it as co-instructors, and a single instructor can be added this way
> to any number of sessions. Only studio staff can add or remove a co-instructor.
> Every instructor can see one list of every session where they are the primary
> instructor or a co-instructor."

Self-imposed constraints: keep the primary instructor on `Session` and use the
phase 0 junction for co-instructors; never let the client choose whose timetable
it reads; keep every other session/class endpoint staff-only; no instructor write
access to sessions or bookings.

### What I got

- `sessionInstructor.service.js` and routes for add/remove, with replies that
  return the refreshed session.
- `GET /api/sessions/mine`, declared before the staff guard and restricted to
  instructors. It scopes by `req.user.id`, never by a query parameter.
- Session serialisation now includes `coInstructors`, so lists, details and the
  booking modal all agree.
- 8 backend tests covering multiple co-instructors, duplicates, primary/staff
  rejection, unknown ids, one instructor across many sessions, removal,
  account-preserving deletion, timetable scoping and cross-role denial, plus
  cascade on session deletion.
- A **Co-teach** modal on each class-detail session row and co-instructor names
  in the instructor column.
- A `/my-sessions` timetable for instructors with Upcoming/Past/All filters,
  Primary/Co-instructor badges, lead and co-teacher names, and seat counts.
- Seed now assigns Priya to the first Morning Ballet and Diego to a Power
  Pilates session, so the timetable is not empty.

### What I corrected

1. **The first timetable test expected the primary instructor to own a session
   whose instructor had been reassigned.** The fixture changed the third
   session's primary to an outsider, so the correct primary list had two rows,
   not three. Fixed the expectation; the endpoint was right.
2. **A table read raced the parent refresh after removing a co-instructor.** The
   modal updated immediately from the response, but the class-detail table still
   showed the removed name until the parent `load()` finished. Re-reading the
   row showed the correct single co-instructor, and a console check showed no
   errors. This is the same React-refresh race seen in earlier goals, not a
   product bug.
3. **Dashboard copy overstated instructor abilities.** It claimed instructors
   could view bookings and record attendance, which arrive with later goals.
   Reduced the list to the timetable that actually exists and linked the
   dashboard card to `/my-sessions`.
4. **The schema comment described `bookedCount` as including settled rows.** The
   Goal 4 implementation decrements the counter on settlement, so the comment
   now says `BOOKED` only, matching the guard and tests.

## Goal 6 — finding bookings

### Prompt

The user replied `next`, so this execution covered Goal 6 only. The governing
requirement:

> "One list shows bookings across every session the viewer can see, with a text
> search over member name and email, filters for class, session and status,
> sorting by booked time, status or session, and pagination showing the total
> number of matches. All of this must happen on the server — do not load every
> booking into the browser and filter there."

Self-imposed constraints: keep one endpoint instead of duplicated staff and
instructor variants; derive the visible-session scope from the token; keep every
booking mutation staff-only; preserve the existing single-session call used by
the booking modal; do every search, filter, sort, count and page slice in the
database.

### What I got

- `bookingFilterSchema` with optional search/class/session/status, validated
  sort and direction, coerced page and page size, empty-string handling and
  strict rejection of unknown parameters.
- `GET /api/bookings` now returns `bookings`, `pagination` and the applied
  `filters`. Staff see every session; instructors are scoped in the query to
  sessions they lead or co-teach. Out-of-range pages clamp to the last page.
- `GET /api/bookings/options` returns class and session choices under the same
  scope, so filter dropdowns cannot reveal another instructor's schedule.
- Booking routes are authenticated for reads; create, cancel and settle remain
  staff-only.
- A `/bookings` page for both roles with debounced text search, class/session/
  status selects, six sort choices, page-size choice, previous/next controls,
  result counts, filter reset, empty/error states and an **Open class** link for
  staff.
- Every instructor timetable row now links to `/bookings?sessionId=…`, which
  opens the list with that session preselected.
- 13 tests covering pagination and totals, page clamping, case-insensitive name
  and email search, combined filters, all sort modes, instructor scoping,
  out-of-scope sessions, scoped options, read-only instructor access, validation
  and authentication. Seed data now spans several classes and statuses,
  including a settled past session.

### What I corrected

1. **Prisma cannot order a relation by two nested fields in one object.** The
   first session-sort attempt used
   `{ session: { date, startTime } }` and Prisma rejected it. Split into two
   orderBy entries; the tie-breakers keep pagination stable.
2. **My first descending-session expectation was wrong within a session.** I had
   reversed the rows inside each session; the implementation keeps `bookedAt`
   ascending as a tie-breaker, which is the documented deterministic behaviour.
   Corrected the test, not the service.
3. **A browser wait expected one "Test Booker" match when the demo data had
   two** (one booked, one cancelled). The search was correct; the assertion was
   not. Re-ran with the real count.
4. **Two cosmetic line joins** from earlier edits were cleaned up:
   `listSessions` and the seed's `firstDemoSession` declaration. No behaviour
   changed.
5. **Deliberate choices recorded rather than hidden:** status sorting is
   alphabetical, out-of-scope instructor sessions return an empty page instead of
   `404`, and out-of-range pages clamp to the last page (Decision 16).

## Goal 7 — recurring generation and attendance CSV

### Prompt

The user replied `next`, so this execution covered Goal 7 only. The governing
requirement:

> "Studio staff can bulk-generate class sessions for a class across a date range
> from a recurring weekly pattern — the same class, instructor, room and start
> time repeated each week, for example. The result reports which sessions were
> created and which were skipped because the chosen instructor or room was
> already booked in an overlapping window. Separately, export a session's
> attendance — every booking with its member and final status — as a CSV file."

Self-imposed constraints: reuse the existing schedule-conflict service rather
than reimplementing overlap rules; keep the entire generation in one transaction
so a report never describes a partial write; make retries safe; return structured
skip reasons, not just a count; build the CSV from live rows with proper escaping;
keep generation and export staff-only.

### What I got

- `recurringSessionSchema`: class, inclusive start/end dates, weekday array
  (`0`–`6`), start time, instructor, room, optional duration/capacity; rejects an
  end before the start, duplicate weekdays, a range over 366 days and unknown
  fields.
- `POST /api/sessions/recurring` in `session.service.js`: walks each matching
  weekday, reports `DUPLICATE` for an existing class/date/time, otherwise calls
  `assertNoScheduleConflicts` and creates the session. A clash becomes a skipped
  entry with `reason: 'SCHEDULE_CONFLICT'`, a message and structured conflicts.
  The response is `{ created, skipped, summary }`.
- `GET /api/sessions/:id/attendance.csv`: every booking with class, session date,
  start time, room, member name, email, status and booked/cancelled/settled
  timestamps. RFC-style quoting, doubled quotes, CRLF rows and a formula-injection
  guard; `text/csv` plus an attachment filename.
- A **Generate schedule** modal on the class detail page with date range, weekday
  chips, time, room, instructor, optional overrides, a live candidate count and a
  created/skipped report with per-date reasons.
- A **CSV** action on every session row using an authenticated Axios blob and an
  object-URL download, because a plain link cannot carry the bearer token.
- 11 tests covering weekly expansion, multiple weekdays, overrides, room and
  instructor clashes, duplicate/idempotent reruns, validation, archived classes,
  invalid references, authorisation, CSV content/escaping, empty exports, unknown
  sessions and instructor denial.

### What I corrected

1. **The report would have disappeared after generation.** My first modal reset
   effect depended on the `rooms` and `instructors` arrays. The parent reloads
   after a successful batch, those arrays get new identities, and the effect
   cleared the result the user was reading. Changed the dependencies to the open
   flag and class id, with a comment explaining why.
2. **Redundant completion button.** The result view had an internal **Done**
   button while the modal footer already had **Close** and **Generate another**;
   removed the duplicate.
3. **Cleaned an unused prop** (`onClose`) from the result subcomponent after the
   duplicate button was removed.
4. **A browser verification script used `setTimeout` in the tool runtime**, which
   is not available there. The DOM configuration had already been applied, so I
   inspected the modal state, confirmed the three matching Mondays and clicked
   Generate directly. This was a harness limitation, not an app bug.
5. **Deliberate choices recorded:** generation is synchronous and capped at 366
   days; an existing class/date/time is a `DUPLICATE` skip so reruns are
   idempotent; CSV includes every status and is staff-only (Decision 18 and 19).

## Goal 8 — the dashboard and analytics

### Prompt

The user replied `next`, so this execution covered Goal 8 only. The governing
requirement:

> "A landing view shows headline numbers — sessions today, bookings made today,
> no-shows this week, and members currently waitlisted. It also breaks bookings
> down by status and by class, and charts attendance per week over the last eight
> weeks."

Self-imposed constraints: compute every number on the server from live data; make
the dashboard role-aware without exposing another instructor's sessions; keep the
four headline definitions explicit and tested; avoid adding a charting dependency
for eight columns; keep the existing booking page as the drill-down target.

### What I got

- `GET /api/dashboard`, authenticated for both roles:
  - four headline numbers (sessions today, bookings created today, no-shows on
    sessions in the current Monday-based week, distinct waitlisted members)
  - `byStatus` with all five statuses zero-filled, and `byClass` rolled up from
    per-session `groupBy` counts
  - eight attendance buckets (current week plus the previous seven) with
    attended, no-show and cancelled totals
  - a `scope` object and reporting period, both derived from the verified token.
- Shared `sessionVisibilityWhere` helper so the booking list and dashboard use
  identical instructor scoping.
- A redesigned landing page with four linked stat cards, a dependency-free
  stacked bar chart, status bars, a class breakdown with archived badges, quick
  links and an account summary.
- Booking-page support for `?status=` and `?classId=` so the dashboard can open a
  pre-filtered result list.
- Richer seed data: five older sessions with settled bookings spread across the
  reporting window, so a fresh database shows a real attendance trend.
- 6 tests covering authentication, empty data, headline numbers, status/class
  breakdown, weekly bucketing (including exclusion outside the window) and
  role scoping for a primary instructor, a co-instructor and an outsider.

### What I corrected

1. **A race in browser verification.** The first check read the booking page
   immediately after its heading appeared, before the first request had
   populated the table, and I briefly misread the empty table as a broken deep
   link. Waiting for the actual match count showed both `?status=` and
   `?classId=` working.
2. **An async value crossed the tool boundary.** A dashboard inspection returned
   an unawaited promise, so the API section was undefined. Re-ran the evaluation
   with `await` and confirmed the instructor payload directly.
3. **Deliberate definitions recorded:** bookings-made-today uses creation time,
   waitlisted members are distinct, weeks start Monday and include the current
   week, and an instructor's dashboard is scoped rather than hidden (Decision 20).
4. **Chart choice recorded:** plain layout bars instead of a chart library, with
   deep links into the filtered booking list (Decision 21).

## Goal 9 — history you cannot rewrite

### Prompt

The user replied `next`, so this execution covered Goal 9 only. The governing
requirement:

> "Every booking has a timeline showing when it was created, every status change
> with the old and new status and who made it, and any notes staff leave about
> it. Nothing in this timeline can be edited or deleted after the fact, including
> by studio staff."

Self-imposed constraints: append events inside the transactions that already
change bookings; expose no route that can mutate an event; scope reads with the
same helper as the booking list; keep notes staff-only; make the immutability
visible in the interface rather than only in a policy document.

### What I got

- `GET /api/bookings/:id/history`, authenticated for both roles and scoped to the
  viewer's visible sessions, returning the booking summary, `immutable: true` and
  ordered events with actor name and role.
- `POST /api/bookings/:id/notes`, staff-only, trimmed and limited to 1–1000
  characters, appending a `NOTE` event with the actor from the verified token.
- Timeline entries already written by creation, cancellation, waitlist promotion
  and settlement now carry their actor and are surfaced by the API.
- A `BookingHistoryModal` opened from every row on `/bookings`, with a booking
  summary, an append-only notice, a staff note form and a visual event timeline.
  Instructors see the same timeline read-only.
- Seed changes: status-change events carry the staff actor and a demo staff note
  is added once to the first session's earliest booking.
- 8 tests covering authentication, the full create/note/cancel sequence, waitlist
  promotion, settlement, instructor scoping, unknown ids, note validation and
  append-only enforcement across every forbidden HTTP method.

### What I corrected

1. **A mistaken visibility assumption in the first test.** I initially expected
   the primary instructor to read a co-taught session's timeline; in this schema
   the co-instructor is the one who can see it. The test now asserts each role
   against the sessions they actually lead or co-teach.
2. **Immutability made structural.** Rather than relying on a hidden UI, the API
   registers no event mutation route at all, and a test asserts that `PUT`,
   `PATCH` and `DELETE` attempts return `404` and leave the event rows unchanged.
3. **Actor attribution fixed at write time.** Notes and status events take the
   actor from the verified token, and the response sanitises the actor to
   `{ id, name, role }`, so a caller cannot attribute an action to someone else
   or read a password hash.

## Goal 10 — alerts that come back

### Prompt

The user replied `next`, so this execution covered Goal 10 only. The governing
requirement:

> "Any member whose membership expiry date falls within the next seven days, or
> has already passed, appears in an alerts area, with a count badge visible in
> the navigation. Studio staff can dismiss the alert. If staff set a new, later
> expiry date and that date later falls within seven days again, the alert
> returns."

Self-imposed constraints: compute the window on the server from the studio date;
key a dismissal to the exact expiry date that was seen; never let the browser
decide whether a member is in scope; keep the nav badge in step with edits; and
make the dismissal semantics visible in the interface and the docs.

### What I got

- `GET /api/alerts/memberships`, staff-only, returning every member whose expiry
  is on or before `today + 7 days` (expired memberships included), ordered by
  urgency, with server-classified `EXPIRED`/`EXPIRING` and a day count.
- `POST /api/alerts/memberships/:memberId/dismiss`, staff-only, with the expiry
  date the client displayed. Unknown members return `404`; a changed expiry
  returns `409 ALERT_CHANGED`; a member outside the window returns
  `409 ALERT_NOT_DUE`; a valid dismissal upserts against the unique
  `(memberId, expiryDate)` key and returns the new count.
- An `AlertsProvider` that feeds the staff navigation badge and the alerts page.
  The badge only appears when the count is above zero, and it refreshes after a
  dismissal or a member edit.
- An alerts page listing member, expiry, relative day sentence, expired/expiring
  badge and a per-row Dismiss action, with an empty state, a refresh action, a
  link to the member directory and an explanation of when an alert returns.
- Seed data already put one expired member and one member three days out inside
  the window, so a fresh database demonstrates the feature without extra rows.
- 8 tests covering authentication and role blocking, window boundaries (today
  and exactly seven days), ordering, the empty list, dismissal persistence and
  idempotency, the alert returning after a new expiry, stale-date rejection,
  outside-window rejection, validation and unknown members.

### What I corrected

1. **A dismissal that follows the date, not a boolean.** The first design would
   have set `alertDismissed = true` on the member. That passes the simple case but
   fails the requirement's return case, because a new expiry would stay hidden.
   The final table stores the expiry that was dismissed, and the unique key makes
   the same dismissal harmless.
2. **The client sends what it saw.** Dismissal takes an `expiryDate` rather than
   only a member id. The service rejects a mismatch with a `409`, so a stale tab
   cannot silently suppress an alert that has since changed.
3. **Server-owned window.** The day count and membership of the window are
   computed from the API's studio date, not the browser's clock, keeping alerts
   consistent with the wall-clock session model.

## Repository history split

After the ten goals were pushed, I asked for a finer-grained history rather than
one commit per goal. The prompt was, in effect:

> "more granular than one commit per goal/module ... i would like this"

I generated a script that checked out the final tree commit by commit, re-staged
each module's files into layer-specific commits (`feat(api)`, `test(api)`,
`feat(web)`, `docs`), asserted that the final tree hash was byte-identical to the
old tip, and only then force-pushed with `--force-with-lease`. The result is 46
commits instead of 13, with `backup/pre-split` and `pre-split-backup` kept
locally. The force-push was the one irreversible step, so the tree comparison
and a remote commit count were checked first.

## Goal 11 — deployment preparation

The prompt was simply:

> "ok continue with next task"

The next task from the recovery file was the final deployment and submission
phase. The work asked for was: verify the production build, prepare the
PostgreSQL path, publish the repository and live URL if possible, and complete
`SUBMISSION.md` honestly.

### What I got

- Production static serving in `server/src/app.js`, with an `existsSync` guard,
  cache headers, and an `index.html` fallback for React Router routes.
- `CLIENT_ORIGIN` defaulting to `RENDER_EXTERNAL_URL`, so same-origin CORS works
  on the generated Render host without hard-coding it.
- A `render.yaml` Blueprint for one free web service and one free Render
  Postgres database, plus a `deploy:build` script that generates the PostgreSQL
  schema, regenerates Prisma, pushes the schema and seeds.
- Local verification of the complete production path, first against SQLite and
  then against a disposable PostgreSQL 16 container.

### What I corrected

1. **The first PostgreSQL build failed with `EPERM`** while replacing Prisma's
   Windows query-engine DLL. The cause was the still-running Vite/API dev
   process holding the file, not a Prisma or schema problem. I stopped the dev
   server tree, reran the build, and regenerated the SQLite client afterwards.
2. **My first PowerShell API probes assumed the wrong response shapes**
   (`$alerts.alerts[0].member.name`, `$created.id`). The API returns `name` at
   the top level and wraps created bookings. I inspected the JSON and corrected
   the probe instead of changing working server code.
3. **I did not fake the live URL.** The first attempt stopped at Render's
   account boundary rather than calling a tunnel or localhost "deployed". After
   the owner signed in, I applied the Blueprint and verified the real public URL
   before updating `SUBMISSION.md`.
4. **I chose one service over the brief's suggested three-tier example.**
   Vercel plus Render plus Supabase would mean three accounts and a
   cross-origin API URL. A single Express process serving both the API and the
   built SPA needs one account and one origin, and still uses a managed Postgres
   database. The trade-offs are recorded as Decision 25.

## Goal 12 — branding, registration and Google sign-in

The prompt was:

> "continue whatever u were doing, also the webstie name is studioBook not studio
> north, also there is no registration page, directly sign in page, so, generate
> registrstion page, also include the directly eith google account login option"

### What I got

- Every "Studio North" reference became **StudioBook**, including the page title,
  sidebar, auth hero and favicon.
- A public `/register` page and `POST /api/auth/register`, creating instructor
  accounts and signing the new user straight in.
- Shared `AuthShell` and `GoogleButton` components so sign-in, registration and
  the OAuth callback have consistent branding.
- A real Google OAuth 2.0 authorization-code flow with a signed state token,
  server-side code exchange, verified-email matching and config-gated UI.
- 15 new tests (8 registration, 7 Google), taking the suite to 130.

### What I corrected and decided

1. **Registration cannot choose a role.** The public form always writes
   `INSTRUCTOR`; accepting a `role` field would let anyone grant themselves
   studio-wide access. Staff accounts stay staff-created. A test explicitly sends
   `role: 'STAFF'` and asserts the stored role is still `INSTRUCTOR`.
2. **The Google button is disabled, not dead, when unconfigured.** The first
   draft would have shown a button that redirected to Google with an empty client
   id. The API now reports `{ google }` through `/api/auth/providers`, and the
   page explains the missing configuration instead of failing after a click.
3. **The OAuth token goes in the URL fragment.** Putting it in a query string
   would write the JWT into access logs and proxy history. The callback page reads
   the fragment and immediately clears it with `history.replaceState`.
4. **Google matches by verified email rather than adding a schema table.** This
   keeps the deployed schema unchanged and lets an existing instructor keep their
   sessions. The trade-off — no stored provider subject and no unlink UI — is
   recorded as Decision 27.
5. **The real Google consent leg needs the owner's OAuth client.** The state
   round-trip, callback, exchange, profile, role and error paths are tested with a
   stubbed Google, but I did not claim a live Google login without a real client
   id and secret. The live site shows the option as disabled until those two
   environment variables are added in Render.

## Goal 13 — final acceptance audit

The prompt was:

> "next"

The next step was not a new feature but a pass over the public site's edge paths:
the OAuth callback, readable failure states, duplicate registration, sign-out, the
404 page and the mobile auth layout.

### What I got

- A fix for a real routing bug: `/auth/callback` sat behind `PublicOnlyRoute`, so
  a Google return while an older session was still active was redirected to `/`
  and the new token was silently ignored. The callback now always runs, and a
  token guard stops the initial session restore from overwriting a newer sign-in.
- Live verification that a valid incoming token replaces the active session
  (staff → instructor) and an invalid token shows the failure screen and clears
  the session.
- Full-page error redirects checked for denied, invalid state, unconfigured and
  unverified email; all map to readable messages and clear the URL fragment.
- Duplicate registration shows “An account with that email already exists”;
  mismatched passwords are blocked in the browser before any request.
- Sign-out clears the token and returns to `/login`; an unknown SPA route renders
  the 404 page; a narrow-width screenshot of the registration page confirmed the
  single-column layout, with the hero panel hidden as intended.

### What I corrected

1. **The callback guard was wrong for OAuth.** Public-only protection is correct
   for sign-in and registration, but an OAuth callback is an authentication
   event, not a page an already-signed-in user should be bounced away from.
2. **Session restore needed a stale-response guard.** Without it, an in-flight
   `/auth/me` call started with the old token could clear or overwrite the user
   set by the callback. The effect now applies its result only if the stored token
   is still the one it started with.

