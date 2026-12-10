# Project progress

> Recovery file. If the session is interrupted, read this first, then
> `README.md` and the goal currently marked in progress.

## Current phase

Phase 0, Goals 1–10, the live deployment and the public auth extension are
complete. The application is live at **https://studiobook-bzjq.onrender.com** on
Render's free tier, with a seeded Render PostgreSQL database. The public URL was
smoke-tested as both roles; instructor registration works, and Google sign-in is
built and configuration-gated. A final acceptance audit also checked the OAuth
callback, error messages, duplicate registration, sign-out, the 404 page and the
mobile auth layout.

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
| 10 | Expiring membership alerts | Done — 8 tests, staff badge and dismissal browser-verified, date-keyed dismissals |
| — | Public auth extension | Done — 15 tests, StudioBook branding, instructor registration, optional Google OAuth with a signed state and verified-email linking |

## Final phase

| # | Goal | Status |
|---|------|--------|
| — | Deployment and final submission | Done — live on Render at https://studiobook-bzjq.onrender.com, seeded PostgreSQL, both roles verified |

## Stack and environment

- Node.js v26.13.1, npm 11.20.0, Git 2.52.0 (Windows).
- No local PostgreSQL service; Docker Desktop can start a disposable PostgreSQL
  16 container, which was used to verify the deployment build path.
- React 19 + Vite 6 + Tailwind CSS 4 + React Router 7 + Axios + lucide-react.
- Express 4 (ESM) + Prisma 6 + Zod + JWT + bcryptjs + Helmet + rate limiting.
- Test tooling: Vitest 3 + Supertest.
- Local URLs: API `http://localhost:4000`, web `http://localhost:5173`.
- Live URL: `https://studiobook-bzjq.onrender.com` (Render free web service +
  PostgreSQL 18; sleeps when idle, database expires after 30 days).
- Production preview (single service): `NODE_ENV=production` + built client on
  `http://localhost:4100`; not committed as a running process.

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
- Membership alerts for staff at `/alerts` and as a navigation count badge:
  every membership already expired or expiring within seven days, ordered by
  urgency, with the expiry date, relative day count and a Dismiss action. A
  dismissal is keyed to the exact expiry date that was seen, so a new later expiry
  that comes within the window restores the alert. Instructors have no nav item
  and the API returns `403`.
- Seeded demo users, five classes, three rooms, 11 upcoming sessions plus six
  recent past sessions with settled bookings across the eight-week window, six
  members (including one already expired and one expiring in three days),
  bookings across several classes and all five statuses, four demo bookings on
  the first session, a demo staff note, and two co-taught sessions.

## Files created/modified

### Public auth extension additions
- Server
  - `server/src/validation/auth.js` (`registerSchema`, no role field)
  - `server/src/services/auth.service.js` (`register`, forced `INSTRUCTOR`)
  - `server/src/services/google.service.js` (signed state, code exchange,
    verified-email matching, instructor provisioning, error slugs)
  - `server/src/controllers/auth.controller.js` (`registerAccount`, `providers`,
    `googleStart`, `googleCallback`)
  - `server/src/routes/auth.routes.js` (register, providers, Google routes)
  - `server/src/middleware/rateLimit.js` (`registerLimiter`)
  - `server/src/config/env.js` (optional Google client id/secret/redirect URI,
    `primaryClientOrigin`, `apiOrigin`)
- Client
  - `client/src/components/auth/AuthShell.jsx` (shared auth branding/layout)
  - `client/src/components/auth/GoogleButton.jsx` (enabled/disabled states)
  - `client/src/pages/RegisterPage.jsx`
  - `client/src/pages/AuthCallbackPage.jsx`
  - `client/src/pages/LoginPage.jsx` (providers, Google, registration link,
    OAuth error messages)
  - `client/src/context/AuthContext.jsx` (`register`, `completeLogin`)
  - `client/src/api/auth.js` (`registerRequest`, `fetchAuthProviders`,
    `googleSignInUrl`)
  - `client/src/App.jsx` (`/register`, `/auth/callback`)
  - `client/index.html`, `favicon.svg`, `navigation.js`, `Sidebar.jsx`,
    `UsersPage.jsx` (StudioBook branding/copy)
- Tests
  - `server/tests/auth-register.test.js` (8)
  - `server/tests/google-oauth.test.js` (7)

### Deployment preparation additions
- Production serving
  - `server/src/app.js` (serves `client/dist` in production, SPA fallback,
    cache policy, warning when the build is absent)
  - `server/src/config/env.js` (`CLIENT_ORIGIN` defaults to
    `RENDER_EXTERNAL_URL`)
  - `render.yaml` (free Render web service + free Render Postgres)
  - `server/package.json` (`deploy:build`, `prisma:generate:postgres`)
  - root `package.json` (Node engine range)
- Docs
  - `docs/architecture.md` (production topology and deployment path)
  - `docs/schema.md` (PostgreSQL verification)
  - `docs/plan.md` (deployment actual and account-bound remainder)
  - `docs/decisions.md` (Decision 25)
  - `docs/ai-prompts.md` (history split and deployment prompts)
  - `PROGRESS.md`, `SUBMISSION.md`
- Hosting
  - Render Blueprint `studiobook` (web service `srv-dccjdanf3r2c73fp8dgg` +
    PostgreSQL 18 `studiobook-db`), live at
    https://studiobook-bzjq.onrender.com

### Goal 10 additions
- Server
  - `server/src/services/alert.service.js` (window query, classification,
    date-keyed dismissal with stale-data checks)
  - `server/src/controllers/alert.controller.js`
  - `server/src/routes/alert.routes.js` (staff-only `GET /memberships`,
    `POST /memberships/:memberId/dismiss`)
  - `server/src/validation/alert.js` (`dismissMembershipAlertSchema`)
  - `server/src/routes/index.js` (route mount)
  - `server/tests/alerts.test.js` (8 tests)
- Client
  - `client/src/pages/AlertsPage.jsx`
  - `client/src/context/AlertsContext.jsx` (staff alerts, count, refresh, dismiss)
  - `client/src/api/alerts.js`
  - `client/src/components/layout/Sidebar.jsx` (count badge)
  - `client/src/navigation.js` (staff Alerts item)
  - `client/src/App.jsx` (staff-only `/alerts` route)
  - `client/src/main.jsx` (`AlertsProvider`)
  - `client/src/pages/MembersPage.jsx` (refresh the badge after an expiry edit)
- Docs
  - `docs/architecture.md`, `docs/schema.md`, `docs/plan.md`,
    `docs/decisions.md` (Decision 24), `docs/ai-prompts.md`
  - `PROGRESS.md`, `SUBMISSION.md`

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
- No schema migration was needed in Goals 5–10. Recurring patterns are expanded
  into ordinary `Session` rows; attendance CSV is derived at request time; the
  dashboard aggregates existing `Session` and `Booking` rows; the booking
  timeline uses the `BookingEvent` table created in Phase 0; alerts use the
  `MembershipAlertDismissal` table created in Phase 0.
- Browser tests have added local-only data: `Test Booker`, `Jordan Blake`,
  extra sessions on 7/20 Dec and earlier. These are not seed records. The Goal 7
  temporary generation/conflict sessions were deleted after verification.

## Tests executed and results

| Command / check | Result |
|-----------------|--------|
| `npm --prefix server test` | 13 files, **130 tests passed** (auth 10, registration 8, Google 7, authorization 7, classes 11, sessions 15, bookings 18, co-instructors 8, booking-search 13, recurring 11, dashboard 6, booking-history 8, alerts 8) |
| `npm --prefix client run build` | Production build succeeded (1704 modules, 460.03 kB JS) |
| Browser (staff): alerts list | `/alerts` showed Owen Clarke (expired 5 days ago) and Luis Romero (expires in 3 days) with a navigation badge of **2** and the seven-day window end (16 Dec 2026) |
| Browser (staff): dismiss | Dismissing Luis removed his row and reduced the badge to **1**; a reload kept the dismissal |
| Browser (staff): later expiry outside window | Edited Luis to 18 Dec; the badge stayed **1** because the date is outside the seven-day window |
| Browser (staff): new expiry inside window | Edited Luis to 14 Dec; the alert returned as “Expires in 5 days” and the badge returned to **2**, even though the old 12 Dec dismissal still existed |
| Browser (instructor): access | No Alerts nav item; direct `/alerts` showed the restricted-area page; `GET /api/alerts/memberships` returned `403 FORBIDDEN` |
| Browser: session restore | Staff token restored and the badge returned to **2** with both alerts |
| Browser console during Goal 10 flows | No application errors |
| Production build on one origin (SQLite) | `NODE_ENV=production` server on port 4100 served `/`, `/bookings` (SPA refresh) and hashed assets; `/api/health` 200; unknown `/api` route returned the JSON `404`; staff login and the dashboard loaded with no console errors |
| PostgreSQL schema and seed | `npm --prefix server run deploy:build` against a disposable PostgreSQL 16 container generated the PostgreSQL client, pushed every table and seeded classes, rooms, sessions, members, bookings, history, co-instructors and alerts |
| PostgreSQL API smoke | Login, dashboard aggregates, case-insensitive `search=PRIYA`, and the alert list all succeeded on PostgreSQL |
| PostgreSQL writes | Dismissed an alert twice (idempotent upsert, unique key intact); created a booking with a `CREATED` event, then cancelled it (`STATUS_CHANGED`), on PostgreSQL |
| PostgreSQL production UI | Production server on port 4101 served the built SPA; staff login opened the dashboard, the alerts badge showed the post-dismissal count of **1**, and the console was clean |
| Local environment restored | Disposable container removed, Docker Desktop stopped, Prisma client regenerated for SQLite, and the development API/web returned 200 again |
| Live Render health | `https://studiobook-bzjq.onrender.com/api/health` returned `200` with `{"status":"ok"}` |
| Live Render staff API | Staff login returned a staff token; dashboard reported 29 bookings made today, 5 classes, search `PRIYA` returned 6, alerts returned 2 |
| Live Render staff UI | Dashboard rendered the seeded metrics, breakdowns and eight-week chart; nav badge showed 2 alerts; browser console clean |
| Live Render SPA route | Hard load of `/bookings` returned the app with 20 rows of 29 matches (React Router fallback working) |
| Live Render instructor | Instructor login showed Dashboard / My sessions / Bookings only, scoped dashboard, 12 bookings, and `403` on alerts and members |
| Live Render API 404 | An unknown `/api` path returned the JSON `404` envelope, not the SPA HTML |
| Live Render first build | Blueprint sync created the service and database and reached **Live** |
| Live Render branding | The live title, sign-in/registration screens and sidebar show **StudioBook**; no “Studio North” text remains |
| Live Render registration | The public form created an instructor (`Robin Vale`), signed them in, and landed on the scoped dashboard with no console errors |
| Live Render registered login | Signed out and back in with the registered password; the same instructor account loaded |
| Live Render Google state | `/api/auth/providers` returns `{ google: false, registration: true }`; the button is disabled with an explanation rather than offering a dead link |
| OAuth callback replacement (local) | Signed in as staff, then opened `/auth/callback#token=<instructor token>`; the session switched to the instructor and the hash was cleared. An invalid token showed the sign-in-failed screen and cleared the session |
| OAuth error states (live) | Full-page `/login#error=…` loads mapped denied, invalid-state, unconfigured and unverified-email slugs to readable messages and removed the hash |
| Registration errors (local) | Duplicate email showed “An account with that email already exists”; mismatched passwords were blocked before any request |
| Sign out and 404 (live) | Sign out cleared the token and returned to `/login`; an unknown SPA route rendered the 404 page with a dashboard link |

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
- Membership alerts are recomputed per request, so an open page does not roll
  over at midnight until it refreshes. A dismissal is shared across staff for the
  studio and records only the latest dismissing actor; it is tied to the exact
  expiry date, not a personal inbox. Expired memberships keep alerting until
  dismissed or edited (Decision 24).
- PostgreSQL deployment is live on Render: PostgreSQL 18, schema pushed and
  seeded during the deploy build, exercised through the public URL as both roles.
  Free Render Postgres expires 30 days after creation and the free web service
  sleeps when idle (first request can take ~50 seconds). Render's Blueprint keeps
  the service in sync with `main`, so a future push also reseeds relative dates.
- Public registration can only create instructors; that is deliberate, and staff
  accounts remain staff-created. There is no email-verification step, so a
  throwaway instructor account is possible but sees no other instructor's data.
- Google sign-in is optional and disabled on the live demo until
  `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are added in Render. It links by
  verified email and does not store a Google subject id, so there is no
  link/unlink management UI (Decision 27).
- Browser accessibility snapshots are truncated in this environment; DOM
  inspection + screenshots are used. Not an app bug.

## Next action

The assignment is deployed and verified. To enable Google sign-in, create an
OAuth 2.0 Web client in Google Cloud Console with
`https://studiobook-bzjq.onrender.com/api/auth/google/callback` as an authorised
redirect URI, then add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as Render
environment variables and redeploy. If the free database is past its 30-day
window, re-apply the Blueprint or move `studiobook-db` to a paid plan. A push to
`main` triggers the Blueprint deploy, which rebuilds and reseeds the demo.
