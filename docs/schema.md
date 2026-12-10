# Schema

> Living document. This revision covers the schema as created in Phase 0, the
> session scheduling rules from Goal 3, the booking lifecycle from Goal 4, the
> co-instructor junction used in Goal 5, the booking search indexes used in Goal
> 6, the recurring generation and attendance CSV behaviour from Goal 7, the
> dashboard reads from Goal 8 and the append-only timeline from Goal 9. All
> tables required by the ten goals exist now; the business services that use them
> are implemented goal by goal.

The canonical schema is `server/prisma/schema.prisma`. Prisma types map to
SQLite types locally (`String` → TEXT, `Int` → INTEGER, `Boolean` → INTEGER,
`DateTime` → DATETIME) and to PostgreSQL types when the deployment variant is
generated. IDs are Prisma `cuid()` strings. All timestamps are UTC.

## Tables

### `User`

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT, PK | cuid |
| `email` | TEXT, unique | normalised to lowercase by validation |
| `name` | TEXT | display name |
| `passwordHash` | TEXT | bcrypt hash, never returned by the API; Google-only accounts get a random unusable hash |
| `role` | TEXT | `STAFF` or `INSTRUCTOR`, validated in application code; public registration always writes `INSTRUCTOR` |
| `createdAt` | TIMESTAMP | default now |
| `updatedAt` | TIMESTAMP | auto-updated |

Public registration and Google sign-in reuse this table. There is no separate
identity or OAuth table: a Google user is matched by verified email, and a new
email creates an instructor. That keeps the schema unchanged but means a Google
subject id is not stored, so provider-account changes are resolved by email.

### `Room`

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT, PK | |
| `name` | TEXT, unique | e.g. "Studio A" |
| `archived` | BOOLEAN | hides a room without deleting history |
| `createdAt`, `updatedAt` | TIMESTAMP | |

### `Class`

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT, PK | |
| `title` | TEXT | |
| `description` | TEXT | |
| `discipline` | TEXT | e.g. Ballet, Pilates |
| `defaultDuration` | INTEGER | minutes |
| `defaultCapacity` | INTEGER | seats |
| `archived` | BOOLEAN | default false |
| `archivedAt` | TIMESTAMP, nullable | set when archived |
| `createdAt`, `updatedAt` | TIMESTAMP | |

Index: `(archived)` for the default/archived list filters.

### `Session`

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT, PK | |
| `classId` | TEXT, FK → `Class.id` | required, exactly one class |
| `roomId` | TEXT, FK → `Room.id` | required |
| `primaryInstructorId` | TEXT, FK → `User.id` | exactly one primary instructor |
| `date` | TIMESTAMP | date-only value at 00:00 UTC |
| `startTime` | TEXT | wall-clock `"HH:mm"` |
| `duration` | INTEGER | minutes; defaults from class, overridable |
| `capacity` | INTEGER | seats; defaults from class, overridable |
| `bookedCount` | INTEGER | denormalised count of seat-holding bookings |
| `createdAt`, `updatedAt` | TIMESTAMP | |

Indexes: `classId`, `date`, `primaryInstructorId`, `roomId`.

**Why date + startTime instead of one instant?** The studio thinks in wall-clock
terms: "Tuesday at 18:30". Storing a UTC instant would display 18:30 as 00:00
for a browser in another timezone. A date-only value plus an `"HH:mm"` string
keeps the schedule stable for every viewer. The service combines them into UTC
instants when it needs to compare against `now` or detect overlapping intervals.
The limitation is that the studio timezone is fixed (effectively UTC) and DST is
not modelled; see `docs/decisions.md`.

**Scheduling semantics.** A session is created with a room and an instructor
from other tables, a date, an `HH:mm` start time, and a duration and capacity
that are copied from the class unless explicitly supplied. Those copies are
snapshots: editing the class defaults later does not rewrite existing sessions,
which is what a studio expects when a template changes. The database stores no
overlap constraint. Overlap (same room or same instructor, intersecting
intervals) is checked in `session.service.js` inside the same interactive
transaction as the insert/update. Two concurrent requests could both pass the
check before either writes; a PostgreSQL exclusion constraint on `tstzrange`
would close that gap, but it is not portable to SQLite. The trade-off is
recorded in `docs/decisions.md`. Deleting a session is refused once any booking
row exists, preserving history for Goals 4 and 9.

**Recurring generation needs no extra table.** A recurring pattern is an input
to the API, not a stored schedule template. The service expands it into ordinary
`Session` rows, so the rest of the system (conflicts, bookings, CSV) has no idea
a session was generated rather than scheduled by hand. The report of created and
skipped dates is computed and returned in the response, not persisted. Re-running
the same pattern is safe because the service treats a session with the same
class, date and start time as a duplicate and reports it as skipped. The date
range is capped at 366 days in validation to keep one transaction bounded.

**Attendance CSV is derived, not stored.** No export table or file exists.
`GET /api/sessions/:id/attendance.csv` reads the session plus its bookings and
members at request time, so the file always reflects the latest settlement
state. This keeps the export impossible to drift from the live data and avoids a
storage or cleanup problem. The trade-off is that a very large session export is
computed on each request; a single-studio session is small enough.

### `SessionInstructor` (many-to-many junction)

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT, PK | |
| `sessionId` | TEXT, FK → `Session.id`, cascade delete | |
| `instructorId` | TEXT, FK → `User.id` | co-instructor |
| `createdAt` | TIMESTAMP | |

Unique `(sessionId, instructorId)` prevents duplicate assignments. The primary
instructor is not stored here; the service rejects adding the primary as a
co-instructor, just as it rejects a staff account. Index on `instructorId`
supports the instructor timetable query. Deleting a session cascades the
junction rows, but deleting an instructor account is blocked while assignments
exist because `User` is referenced without a cascade.

The instructor timetable is `primaryInstructorId = me OR instructorId = me` in
`SessionInstructor`. The caller's id always comes from the verified token, so
there is no "instructorId" query parameter that a user could change.

### `Member`

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT, PK | |
| `name` | TEXT | |
| `email` | TEXT, unique | |
| `membershipExpiry` | TIMESTAMP | date-only at 00:00 UTC |
| `createdAt`, `updatedAt` | TIMESTAMP | |

Index: `membershipExpiry` for the alerts query.

The membership is valid through the expiry date. Booking creation compares
`membershipExpiry` with the studio's current date, so a member expiring today can
still book and one expiring yesterday cannot. The member directory is a staff
surface. Instructors see only the member names embedded in their own session
lists (Goal 5) and the member name/email on bookings for sessions they teach
(Goal 6); they never get the full directory.

### `Booking`

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT, PK | |
| `memberId` | TEXT, FK → `Member.id` | |
| `sessionId` | TEXT, FK → `Session.id` | |
| `status` | TEXT | `BOOKED`, `WAITLISTED`, `CANCELLED`, `ATTENDED`, `NO_SHOW` |
| `activeSlot` | INTEGER, nullable | `1` while active, `NULL` once cancelled/settled |
| `bookedAt` | TIMESTAMP | booking time; FIFO uses this plus id |
| `cancelledAt` | TIMESTAMP, nullable | |
| `settledAt` | TIMESTAMP, nullable | |

Constraints/indexes: unique `(memberId, sessionId, activeSlot)`, `(sessionId, status)`,
`(memberId)`, `(bookedAt)`, `(activeSlot)`.

**Booking search (Goal 6).** The list filters on `Booking.status`, joins to
`Session` for `classId`/`sessionId` and the instructor scope, and searches
`Member.name` / `Member.email` with `contains`. `(sessionId, status)` helps
status-filtered session reads and `(bookedAt)` supports the default ordering
without a full sort. A leading-wildcard text search cannot use a normal B-tree
index on `Member.name`; the dataset for a single studio is small, and a
PostgreSQL deployment could add a trigram index if search volume justified it.
Pagination is `COUNT` plus `findMany` with `skip`/`take`, with `bookedAt` and id
tie-breakers so rows do not repeat or disappear between pages.

**Dashboard analytics (Goal 8).** No table was added. Headline counts use
`Session.date`, `Booking.bookedAt`, `Booking.status` and the existing
`(sessionId, status)` and `(bookedAt)` indexes. Status and per-session counts are
`groupBy` queries; the per-session rows are rolled up to classes in the service
because Prisma cannot group by a relation field. Weekly attendance fetches only
`ATTENDED`/`NO_SHOW`/`CANCELLED` bookings whose session date lies in the
eight-week window, then buckets them by Monday in the service. All dashboard
queries apply the same instructor session scope as the booking list, so an
instructor's counts never include another instructor's sessions. The small
per-studio volume means these are ordinary aggregate reads; a larger deployment
would add a covering index on `(sessionId, status, bookedAt)` or a nightly
summary table.

**The partial-unique trick.** The brief allows a member to cancel, and does not
forbid them re-booking later. A plain unique `(memberId, sessionId)` would block
that forever. PostgreSQL partial indexes (`WHERE status IN ('BOOKED','WAITLISTED')`)
are not portable to SQLite through Prisma, so `activeSlot` stands in for the
predicate: it is `1` for active bookings and `NULL` otherwise. Both databases
treat NULLs as distinct in unique indexes, so multiple historical bookings can
coexist while at most one active booking per member/session can. The occupancy
count and active-slot updates are performed in the same transaction.

### `BookingEvent` (append-only timeline)

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT, PK | |
| `bookingId` | TEXT, FK → `Booking.id` | |
| `type` | TEXT | `CREATED`, `STATUS_CHANGED`, `NOTE` |
| `fromStatus` | TEXT, nullable | |
| `toStatus` | TEXT, nullable | |
| `actorId` | TEXT, nullable, FK → `User.id` | who caused the event |
| `note` | TEXT, nullable | staff note |
| `createdAt` | TIMESTAMP | event time |

Index `(bookingId, createdAt)` for timeline reads. The application exposes no
update or delete operation for this table. A production database would also
revoke UPDATE/DELETE grants from the application role and/or add a trigger.

**Timeline contents (Goal 9).** Every row is written by the action that changes
the booking: `CREATED` on insert, `STATUS_CHANGED` for cancellation, waitlist
promotion and attendance settlement (with `fromStatus` and `toStatus`), and
`NOTE` when staff add a comment. `actorId` points at the signed-in staff user
who performed the action. Timeline reads order by `createdAt` then id and join
the actor's name and role only. Notes are trimmed and limited to 1000 characters
in validation. The API registers only `GET /api/bookings/:id/history` and
`POST /api/bookings/:id/notes`; no route accepts an event id, so a timeline entry
cannot be edited or deleted through the application. Rows created before an
actor was recorded (such as older seed data) keep `actorId` as `NULL` and the UI
describes them as recorded by the studio system.

### `MembershipAlertDismissal`

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT, PK | |
| `memberId` | TEXT, FK → `Member.id` | |
| `expiryDate` | TIMESTAMP | the exact expiry value that was dismissed |
| `dismissedById` | TEXT, FK → `User.id` | |
| `dismissedAt` | TIMESTAMP | |

Unique `(memberId, expiryDate)`. Dismissal is keyed to the date it was made
against, so editing the member to a new later expiry produces a different
`expiryDate` and the alert can reappear. This is deliberate: a boolean
`alertDismissed` flag would suppress the new alert forever.

**Alert windows and dismissal (Goal 10).** The alert list contains every member
whose `membershipExpiry` is on or before `today + 7 days`, where today is a
date-only value in the studio's calendar (UTC). That includes memberships that
expired at any point in the past. A membership is valid through its expiry date,
so an expiry of today is `EXPIRING` with zero days remaining, not expired. The
query orders by expiry then name; the service adds `daysUntilExpiry` and
`EXPIRED`/`EXPIRING`, and both the page and the navigation badge use the same
response. A dismissal only hides the alert while the member's current expiry
equals the dismissed `expiryDate`; the unique key makes repeated dismissal
idempotent. When a member is edited to a new date outside the window, no alert
shows. If that date later falls inside seven days, it no longer matches the old
dismissal and the alert returns.

## Relationship summary

- `User` 1—N `Session` (primary instructor, `primaryInstructorId`).
- `User` N—M `Session` through `SessionInstructor` (co-instructors).
- `Class` 1—N `Session`.
- `Room` 1—N `Session`.
- `Session` 1—N `Booking`.
- `Member` 1—N `Booking`.
- `Booking` 1—N `BookingEvent`.
- `Member` 1—N `MembershipAlertDismissal`; `User` 1—N dismissals.
- `Member` 1—N `Booking` is not unique: a member can book many sessions.

## Database constraints vs application validation

**Enforced by the database**

- Primary keys and foreign keys (referential integrity).
- Unique email on `User` and `Member`; unique room name.
- Unique `(sessionId, instructorId)` for co-instructors.
- Unique `(memberId, sessionId, activeSlot)` for one active booking.
- Unique `(memberId, expiryDate)` for dismissals.
- Cascade delete of junction rows when a session is deleted.

**Enforced by application code**

- Allowed values for `role`, `booking.status`, and event `type` (strings instead
  of database enums, for SQLite/Postgres portability).
- Role permissions (staff vs instructor).
- Booking state machine, membership expiry checks, capacity rules, FIFO
  promotion, settlement-after-start rule.
- Positive durations/capacities, valid dates and times, non-empty class fields.
- Instructor/room interval overlap detection for session scheduling now and
  recurring generation in Goal 7.
- Rejecting sessions in archived classes, unknown rooms, and non-instructor
  primary instructors.
- Refusing to delete a session that has bookings.
- Append-only semantics of `BookingEvent`.
- The membership alert window (expired through seven days ahead), the
  `EXPIRED`/`EXPIRING` classification, and rejecting a dismissal whose expiry
  date no longer matches the member or is outside the window. The database
  enforces only the one-dismissal-per-expiry uniqueness.

The line is drawn where portability and migration simplicity matter. Database
enums and partial indexes would enforce more, but at the cost of two divergent
schemas. The trade-off is revisited in `docs/decisions.md`.

Archive state is a plain `Class.archived` flag rather than a delete. No database
constraint stops a session being attached to an archived class; the session
service rejects that with `409 CLASS_ARCHIVED`, and the flag only controls which
classes queries return. Sessions and bookings are never cascaded from it.

## Deliberate denormalisation

1. **`Session.bookedCount`.** The count of seat-holding bookings is stored on the
   session rather than computed with `COUNT(*)` on every booking attempt. It is
   the atomic capacity guard: a conditional update only succeeds while
   `bookedCount < capacity`, which makes overbooking impossible without a
   read-modify-write race. It is maintained transactionally alongside bookings.
   If it ever drifts, it can be rebuilt from `Booking` rows.
2. **`Booking.activeSlot`.** See the partial-unique explanation above; it
   duplicates information already in `status` to get a portable uniqueness rule.
3. **Date and start time are separate.** Not strictly denormalisation, but the
   schedule avoids storing a derived UTC instant so display never shifts across
   timezones.

## What would break first at 100x the data

- **SQLite's single-writer model.** Every booking and cancellation is a write.
  With 100x traffic, write contention and `SQLITE_BUSY` errors appear first.
  The schema is Postgres-ready; moving the datasource is the fix, not a rewrite.
  Postgres also lets the capacity counter be updated with row-level locking.
- **Unindexed dashboard aggregations.** "Bookings grouped by class" joins
  `Booking → Session → Class` over a growing booking table. Composite indexes
  such as `(sessionId, status)` exist, but a materialised daily summary would be
  needed at very high volume.
- **Booking search.** Filters/sorts over member name/email require joins and
  `LIKE` scans. At 100x, add trigram/`ILIKE` indexes or a search index; pagination
  with `OFFSET` also degrades deep into the list (keyset pagination would help).
- **Timeline volume.** `BookingEvent` grows with every state change. It is
  append-only and will become the largest table; partition by month or archive
  cold bookings eventually.
- **Alert queries.** Membership alerts scan `Member.membershipExpiry`; the index
  helps, but a nightly materialised "expiring soon" set would be better at scale.
- **Counter hot rows.** A popular session's row is updated by every booking; at
  extreme concurrency this serialises on one row. Sharding counters or using a
  queue would be the next step.
- **Overlap checks.** Each schedule write loads sessions in a three-day window
  that share the room or instructor. The existing `date`/`roomId`/`instructor`
  indexes keep that small for a single studio; at 100x, the check should become a
  PostgreSQL exclusion constraint rather than an application scan.

## PostgreSQL deployment check

The canonical schema stays SQLite for local work. `server/scripts/prepare-postgres-schema.mjs`
copies it and changes only the datasource provider, so the models cannot drift.
The deployment build then regenerates the Prisma client against that file,
pushes the schema and seeds it.

That path was run against a disposable PostgreSQL 16 container before writing
the Render Blueprint, not assumed from Prisma's documentation. The check covered:

- `prisma db push` creating every table, unique index and foreign key;
- the rerunnable seed inserting classes, rooms, sessions, members, bookings,
  history, co-instructors and alert data;
- login and the dashboard aggregates;
- case-insensitive booking search using the `mode: 'insensitive'` branch that is
  enabled only when `DATABASE_PROVIDER=postgresql`;
- dismissing an alert twice, confirming the unique `(memberId, expiryDate)` key
  makes the repeated call idempotent;
- creating and cancelling a booking with the resulting `CREATED` and
  `STATUS_CHANGED` timeline events.

The disposable database was removed afterwards and the local Prisma client was
regenerated for SQLite. The same schema is now live on Render PostgreSQL 18 at
https://studiobook-bzjq.onrender.com, where the deploy build pushed and seeded
it and both roles were exercised through the public URL. The free Render
database expires 30 days after creation.
