# Submission

> Status: complete. Phase 0, Goals 1–10, the deployment and the public auth
> extension are done. The application is live on Render with a seeded PostgreSQL
> database, and every claim below was verified against the public URL.

## Links

- **GitHub repository:** https://github.com/AnnapurnaAdhikari/StudioBook
- **Live application:** https://studiobook-bzjq.onrender.com
- **Health check:** https://studiobook-bzjq.onrender.com/api/health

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

### Creating an account

The sign-in page links to a public registration form at `/register`. Public
registration always creates an **instructor** account; studio staff accounts are
created from the staff-only Team screen so a public form cannot grant studio-wide
access. The new account is signed in immediately.

**Google sign-in** is implemented end to end (OAuth 2.0 authorization code, signed
state, server-side code exchange, verified-email matching, instructor
provisioning). It is **disabled on the live demo** until the owner supplies a
Google OAuth client. To enable it, add `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` to the Render service with
`https://studiobook-bzjq.onrender.com/api/auth/google/callback` as an authorised
redirect URI. The button reports its unavailable state honestly rather than
failing after a click.

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | React 19 + Vite 6, Tailwind CSS 4, React Router 7, Axios | Fast SPA development, utility styling, clear routing |
| Backend | Node.js + Express 4 (ES modules) | Small, explicit HTTP layer with middleware-based auth |
| Auth | JWT (HS256) + bcryptjs; optional Google OAuth 2.0 | Stateless bearer tokens and hashed passwords; Google code exchange stays server-side and links by verified email |
| Database | SQLite (development) / PostgreSQL (deployment) via Prisma 6 | Zero-setup relational database locally; provider-portable schema for a managed Postgres deployment |
| Hosting | Render Blueprint (`render.yaml`): one free web service plus free Render Postgres | One account and one origin; the Node service serves both `/api` and the built SPA. Live at `https://studiobook-bzjq.onrender.com` |

## Deployment

**Live now**

- **URL:** https://studiobook-bzjq.onrender.com
- **Host:** Render, `oregon` region, Blueprint managed from
  `AnnapurnaAdhikari/StudioBook` on `main`.
- **Database:** Render PostgreSQL 18, seeded by the deploy build.
- **Build:** installs dev dependencies, builds the React app, generates the
  PostgreSQL Prisma client, runs `prisma db push`, and runs the rerunnable seed.
- **Serving:** the Express process answers `/api/*` and serves the built
  `client/dist` for every other route, with an `index.html` fallback for React
  Router. `CLIENT_ORIGIN` defaults to `RENDER_EXTERNAL_URL`, so same-origin CORS
  works without hard-coding the generated host.

**Verified on the public URL (09–10 Dec 2026)**

| Check | Result |
|-------|--------|
| `GET /api/health` | `200` with `{"status":"ok","service":"studio-booking-api"}` |
| Staff login | `staff@studio.test` returned a staff token and the studio-wide dashboard |
| Seeded data | 29 bookings created today, 5 classes, 6 case-insensitive search matches for `PRIYA`, 2 membership alerts |
| Dashboard UI | “Good afternoon, Ava”, headline metrics, status/class breakdowns and the eight-week chart rendered |
| SPA deep link | A hard load of `/bookings` returned the app and 20 rows of 29 matches |
| Alerts badge | Navigation badge showed the server's alert count |
| Instructor login | `instructor@studio.test` showed the scoped nav (Dashboard, My sessions, Bookings) and an instructor-scoped dashboard |
| Instructor authorisation | `GET /api/alerts/memberships` and `GET /api/members` returned `403`; booking search returned only the instructor's 12 bookings |
| Unknown API route | Returned the JSON `404` envelope instead of the SPA |
| Branding | The live title, auth screens and sidebar show **StudioBook**; no “Studio North” text remains |
| Registration UI | The public form created an instructor, signed them in, and showed the scoped dashboard |
| Registered login | The same account signed out and back in with its password |
| Google capability | `/api/auth/providers` returns `{ google: false, registration: true }`; the live button is disabled with an explanation until OAuth env vars are added |
| OAuth callback edge | Returning to `/auth/callback` while another session was active replaced that session (verified locally with real JWTs); an invalid token showed the failure screen and cleared the session |
| Auth error states | Denied, invalid-state, unconfigured and unverified-email redirects each rendered a readable message on the live sign-in page |
| Duplicate registration | The live API returned `409 EMAIL_IN_USE`, and the form showed “An account with that email already exists” without signing anyone in |
| Sign out and 404 | Sign out cleared the session and returned to `/login`; an unknown route rendered the 404 page |
| Browser console | No new application errors on the live staff, instructor or registration flows |

**Free-tier notes**

- The free web service sleeps after inactivity; the first request after a sleep
  can take about 50 seconds.
- The free Render Postgres instance expires 30 days after creation. Re-applying
  the Blueprint (or moving to a paid database) is needed beyond that.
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
| Extra | Public auth UX | Done | StudioBook branding, instructor self-registration with no role escalation, and config-gated Google sign-in; 15 extra tests (130 total) |

## How much time did you actually spend?

Phase 0 + Goals 1–10 + deployment + the auth extension + the final acceptance
audit: roughly 10 hours of wall-clock work, measured from the first scaffold
file across the milestones, the PostgreSQL check, applying the Blueprint,
building registration/Google sign-in and fixing the OAuth callback edge case.
The full brief budget is 12 hours.

## What would you do next, with another 12 hours?

Harden the deployed app first: refresh-token rotation, Postgres row-lock
verification under real concurrent load, database-level enforcement for
append-only booking history, and a password-reset flow with a transactional
email provider. A scheduled membership-expiry job that notifies staff
proactively would also be a natural next step beyond the in-app alert board.

## What are you least happy with in this codebase, and why?

The JWT-in-localStorage decision (XSS exposure) and the lack of database-level
enforcement for append-only booking history. Both are documented trade-offs
rather than oversights, but they are the first things I would change for a
production system. The deployment itself now runs on Render's free tier, which
sleeps when idle and keeps its Postgres for only 30 days. Google sign-in is
fully wired but stays disabled on the live demo until a real OAuth client is
added, which is an account-bound step I could not complete without the owner's
Google Cloud project.
