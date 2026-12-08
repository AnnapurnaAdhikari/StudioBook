# Project progress

> Recovery file. If the session is interrupted, read this first, then
> `README.md` and the goal currently marked in progress.

## Current phase

Phase 0 complete. Goal 1 complete. **Stopped and waiting for `NEXT` before
starting Goal 2.**

## Completed goals

| # | Goal | Status |
|---|------|--------|
| 0 | Project inspection and environment setup | Done |
| 1 | Accounts and roles | Done — 17 backend tests passing, UI verified in browser |

## Pending goals

| # | Goal | Status |
|---|------|--------|
| 2 | Classes | Not started |
| 3 | Sessions inside classes | Not started |
| 4 | Booking lifecycle and business rules | Not started |
| 5 | Co-instructors | Not started |
| 6 | Finding bookings (server-side search/filter/sort/pagination) | Not started |
| 7 | Recurring schedule generation + attendance CSV | Not started |
| 8 | Dashboard and analytics | Not started |
| 9 | Immutable booking history | Not started |
| 10 | Expiring membership alerts | Not started |
| — | Deployment and final submission | Not started |

## Stack and environment

- Node.js v26.13.1, npm 11.20.0, Git 2.52.0 (Windows).
- No local PostgreSQL and no running Docker daemon → SQLite for development.
- React 19 + Vite 6 + Tailwind CSS 4 + React Router 7 + Axios + lucide-react.
- Express 4 (ESM) + Prisma 6 + Zod + JWT + bcryptjs + Helmet + rate limiting.
- Test tooling: Vitest 3 + Supertest.
- Local URLs: API `http://localhost:4000`, web `http://localhost:5173`.

## Files created/modified (through Goal 1)

### Root
- `package.json`, `.gitignore`
- `PROGRESS.md`, `SUBMISSION.md` (partial)
- `docs/architecture.md`, `docs/schema.md`, `docs/plan.md`, `docs/decisions.md`, `docs/ai-prompts.md`

### Server
- `server/package.json`, `server/.env.example`, `server/.env` (ignored), `server/vitest.config.js`
- `server/prisma/schema.prisma` — all tables for Goals 1–10
- `server/prisma/seed.js` — demo staff/instructor accounts
- `server/scripts/prepare-postgres-schema.mjs` — deployment schema generator
- `server/src/index.js`, `app.js`, `constants.js`
- `server/src/config/env.js`, `src/lib/{prisma,password,tokens}.js`
- `server/src/middleware/{auth,errorHandler,validate,rateLimit}.js`
- `server/src/utils/{httpError,asyncHandler,dates}.js`
- `server/src/validation/{auth,user}.js`
- `server/src/services/{auth.service,user.service}.js`
- `server/src/controllers/{auth.controller,user.controller}.js`
- `server/src/routes/{index,auth.routes,user.routes}.js`
- `server/tests/{globalSetup.js,helpers/db.js,auth.test.js,authorization.test.js}`

### Client
- `client/package.json`, `client/vite.config.js`, `client/index.html`, `client/.env.example`
- `client/public/favicon.svg`
- `client/src/main.jsx`, `App.jsx`, `index.css`, `navigation.js`
- `client/src/api/{client,auth,users}.js`
- `client/src/context/{AuthContext,ToastContext}.jsx`
- `client/src/components/layout/{AppLayout,Sidebar,Topbar}.jsx`
- `client/src/components/ProtectedRoute.jsx`, `RoleGuard.jsx`
- `client/src/components/ui/{Button,Input,Select,Card,Badge,Modal,ConfirmDialog,EmptyState,PageHeader,Spinner,index}.jsx`
- `client/src/pages/{LoginPage,DashboardPage,UsersPage,NotFoundPage}.jsx`
- `client/src/lib/format.js`

## Database

- SQLite database created at `server/prisma/dev.db` via `prisma db push`.
- All tables present: `User`, `Room`, `Class`, `Session`, `SessionInstructor`,
  `Member`, `Booking`, `BookingEvent`, `MembershipAlertDismissal`.
- Seeded users: `staff@studio.test` / `StudioStaff123!`,
  `instructor@studio.test` / `Instructor123!`, plus `priya@studio.test` and
  `diego@studio.test` with `Instructor123!`.
- Test database: `server/prisma/test.db`, reset before each test run.

## Tests executed and results

| Command | Result |
|---------|--------|
| `npm --prefix server test` | 2 files, 17 tests passed (auth 10, authorization 7) |
| `npm --prefix client run build` | Production build succeeded (367.79 kB JS, 35.01 kB CSS) |
| Live API: instructor `GET /api/users` with a valid token | `403 FORBIDDEN` with explanatory JSON |
| Browser: staff login → dashboard → team list → create instructor → toast | Passed, no console errors |
| Browser: sign out → instructor login → no Team nav → direct `/team` | Passed, shows Access denied, no console errors |

## Known issues / notes

- JWT is stored in `localStorage`; documented XSS trade-off in `docs/decisions.md`.
- Logout is client-side only (stateless JWT); no server-side revocation.
- Deployment/provider switch is prepared but not yet exercised against Postgres.
- The dashboard is a role/permissions placeholder until Goal 8 replaces it with
  real analytics. The placeholder copy explicitly says modules are being
  connected, so it is not presented as finished analytics.
- Browser-tool accessibility snapshots return truncated trees in this
  environment; DOM inspection and screenshots were used instead. No app errors.

## Next action

Wait for the user to type `NEXT`. Then implement **Goal 2: Classes** only
(schema already exists; add service, routes, validation, tests, and staff UI with
archive/restore; update docs and commit).
