# Submission

> Status: in progress. Phase 0 and Goals 1–10 are complete. Deployment details will
> be filled in during the final submission phase; nothing here claims a live
> deployment yet.

## Links

- **GitHub repository:** https://github.com/AnnapurnaAdhikari/StudioBook
- **Live application:** pending — not deployed yet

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
| Hosting | Pending (planned: Render API + static/Vercel frontend + managed Postgres) | Free tiers; to be verified, not assumed |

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

Phase 0 + Goals 1–10: roughly 7 hours 55 minutes of wall-clock work, measured
from the first scaffold file across the ten milestones. The full brief budget is
12 hours; the remaining time is reserved for deployment verification and the
final submission pass.

## What would you do next, with another 12 hours?

Verify the deployment first, then harden: refresh-token rotation, Postgres
row-lock verification under real concurrent load, database-level enforcement for
append-only booking history, and a password-reset flow with a transactional email
provider. A scheduled membership-expiry job that notifies staff proactively would
also be a natural next step beyond the in-app alert board.

## What are you least happy with in this codebase, and why?

The JWT-in-localStorage decision (XSS exposure) and the lack of database-level
enforcement for append-only booking history. Both are documented trade-offs
rather than oversights, but they are the first things I would change for a
production system.
