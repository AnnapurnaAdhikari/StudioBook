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

No separate prompt was issued for Goals 4–10 yet.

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

