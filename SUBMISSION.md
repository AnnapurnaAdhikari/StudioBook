# Submission

> Status: Phase 0, Goals 1–10 and deployment preparation are complete. The
> application is ready to deploy and its production/PostgreSQL path was verified
> locally, but there is no public URL yet: Render requires the repository owner's
> account sign-in. Nothing here claims a live deployment.

## Links

- **GitHub repository:** https://github.com/AnnapurnaAdhikari/StudioBook
- **Live application:** pending — see **Deployment** below for exactly what is
  ready, what was tested, and what blocks the public URL

## Notes for the reviewer

Local development:

```
npm install
npm install --prefix server
npm install --prefix client

cp server/.env.example server/.env   # then set JWT_SECRET
npm --prefix server run db:push
npm --prefix server run seed
npm run dev
```

API: `http://localhost:4000` · Web: `http://localhost:5173`

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| Studio staff | staff@studio.test | StudioStaff123! |
| Instructor | instructor@studio.test | Instructor123! |

Additional instructor accounts for co-instructor testing:
`priya@studio.test` and `diego@studio.test`, both `Instructor123!`.

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | React 19 + Vite 6, Tailwind CSS 4, React Router 7, Axios | Fast SPA development, utility styling, clear routing |
| Backend | Node.js + Express 4 (ES modules) | Small, explicit HTTP layer with middleware-based auth |
| Database | SQLite (development) / PostgreSQL (deployment) via Prisma 6 | Zero-setup relational database locally; provider-portable schema for a managed Postgres deployment |
| Hosting | Render Blueprint prepared (`render.yaml`): one free web service plus free Render Postgres | One account and one origin; the Node service serves both `/api` and the built SPA. Production path verified locally, public URL pending owner sign-in |

## Deployment

**Prepared and committed**

- `render.yaml` defines one free Node web service (`studiobook`) and one free
  Render Postgres database (`studiobook-db`).
- The build installs dev dependencies, builds the React app, generates the
  PostgreSQL Prisma client, runs `prisma db push`, and seeds the demo data.
- The server serves `/api` and the built `client/dist` from the same origin, with
  an `index.html` fallback for React Router routes.
- `CLIENT_ORIGIN` defaults to Render's `RENDER_EXTERNAL_URL`, so CORS works on the
  generated host without hard-coding it. Secrets come from Render; `JWT_SECRET`
  is generated and no `.env` file is committed.

**Verified locally**

- Production mode served the SPA and API from one process; login, dashboard,
  bookings and a hard refresh on `/bookings` worked in a browser with no console
  errors.
- A disposable PostgreSQL 16 container was used to run the exact deployment
  build: schema generation, `db push`, seed, case-insensitive search, alert
  dismissal (including the duplicate upsert), and booking create/cancel with
  timeline events all succeeded. The container and local client were restored
  afterwards.

**Where it stopped**

Render's dashboard requires an interactive account sign-in (GitHub/Google/email)
protected by hCaptcha, and no host session, API token or credential was available
in this environment. The previous repository push used the local Git credential
manager, which does not authenticate the Render website. Rather than publish a
tunnel or call localhost "deployed", the live URL is left pending.

**To finish (one step, account owner)**

1. Sign in at <https://dashboard.render.com>.
2. Choose **New → Blueprint**, select `AnnapurnaAdhikari/StudioBook` on `main`,
   and apply the detected `render.yaml`.
3. Wait for the build (the first install plus seed takes a few minutes).
4. Replace the pending live URL above with the generated
   `https://studiobook*.onrender.com` host and smoke-test the seeded logins.

**Free-tier notes**

- The free web service sleeps after inactivity; the first load can take about a
  minute.
- The free Render Postgres instance expires after 30 days. Re-applying the
  Blueprint (or moving to a paid database) is needed beyond that.
- Seeding runs on each deploy so the demo's relative dates stay current. That is
  appropriate for a demo, not for real data.

## Goal checklist

| # | Goal | Status | Notes |
|---|------|--------|-------|
| 1 | Accounts and roles | Done | JWT auth, bcrypt, staff/instructor roles enforced server-side; 17 tests |
| 2 | Classes | Done | Create, view, edit, archive, restore; archived filter; instructor reads/writes blocked; 11 tests |
| 3 | Sessions inside classes | Done | Rooms, scheduling, defaults with per-session overrides, room/instructor conflict detection, class detail page; 15 tests |
| 4 | Booking lifecycle and business rules | Done | Members, Booked vs Waitlisted by atomic capacity, expiry rejection, FIFO promotion, attendance settlement; 18 tests |
| 5 | Co-instructors | Done | Staff-managed co-instructors per session; every instructor gets one scoped timetable; 8 tests |
| 6 | Finding bookings | Done | One server-side list with member name/email search, class/session/status filters, sort by time/status/session, and pagination with totals; instructor scope enforced in the query; 13 tests |
| 7 | Recurring schedule generation and CSV export | Done | Staff repeat a class/instructor/room/time across weekdays and a date range; the server reports created and skipped sessions with room/instructor conflict reasons; a session's complete attendance history downloads as a safe CSV; 11 tests |
| 8 | Dashboard and analytics | Done | Role-scoped landing view with sessions today, bookings created today, no-shows this week and distinct waitlisted members, status/class breakdowns and an eight-week attendance chart; 6 tests |
| 9 | Immutable booking history | Done | Append-only per-booking timeline of creation, every status change with old/new status and actor, and staff notes; no edit/delete route exists; 8 tests |
| 10 | Expiring membership alerts | Done | Staff-only alerts for expired memberships and expiries within seven days, a navigation count badge, and dismissal tied to the exact expiry date so a new later date brings the alert back; 8 tests |

## How much time did you actually spend?

Phase 0 + Goals 1–10 + deployment preparation: roughly 8 hours 40 minutes of
wall-clock work, measured from the first scaffold file across the milestones and
the final deployment pass. The full brief budget is 12 hours.

## What would you do next, with another 12 hours?

Publish and verify the live Render URL first, then harden: refresh-token
rotation, Postgres row-lock verification under real concurrent load,
database-level enforcement for append-only booking history, and a password-reset
flow with a transactional email provider. A scheduled membership-expiry job that
notifies staff proactively would also be a natural next step beyond the in-app
alert board.

## What are you least happy with in this codebase, and why?

The JWT-in-localStorage decision (XSS exposure), the lack of database-level
enforcement for append-only booking history, and the fact that the live URL is
still account-bound rather than published. The first two are documented
trade-offs rather than oversights; the deployment configuration and PostgreSQL
path are tested locally, but I did not want to label a localhost/tunnel preview a
real deployment.
