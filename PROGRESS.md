# Project progress

> Recovery file. If the session is interrupted, read this first, then
> `README.md` and the goal currently marked in progress.

## Current phase

Phase 0 complete. Goals 1–2 complete. **Stopped and waiting for `NEXT` before
starting Goal 3.**

## Completed goals

| # | Goal | Status |
|---|------|--------|
| 0 | Project inspection and environment setup | Done |
| 1 | Accounts and roles | Done — 17 tests, UI verified |
| 2 | Classes | Done — 11 tests, UI verified, archive preserves sessions/bookings |

## Pending goals

| # | Goal | Status |
|---|------|--------|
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

## Implemented functionality

- Email/password login, JWT auth, bcrypt hashing, logout, session restore,
  protected routes, server-side staff/instructor enforcement.
- Staff account creation and listing (Team & accounts).
- Class management: list active/archived/all, create, view, edit, archive,
  restore. Archive is a soft flag; sessions and bookings are untouched.
- Seeded demo users and five demo classes.

## Files created/modified

### Goal 1 and earlier
See the previous revision history in git. Highlights: Prisma schema with all
tables, auth/user services and tests, React shell, docs, PROGRESS, SUBMISSION.

### Goal 2 additions
- Server
  - `server/src/validation/class.js`
  - `server/src/services/class.service.js`
  - `server/src/controllers/class.controller.js`
  - `server/src/routes/class.routes.js`
  - `server/src/routes/index.js` (mount `/api/classes`)
  - `server/tests/classes.test.js`
  - `server/prisma/seed.js` (five demo classes)
- Client
  - `client/src/api/classes.js`
  - `client/src/components/ui/Textarea.jsx`, `client/src/components/ui/index.js`
  - `client/src/components/classes/ClassFormModal.jsx`
  - `client/src/pages/ClassesPage.jsx`
  - `client/src/navigation.js`, `client/src/App.jsx`
- Docs
  - `docs/architecture.md`, `docs/schema.md`, `docs/plan.md`,
    `docs/decisions.md` (Decisions 8–9), `docs/ai-prompts.md`
  - `PROGRESS.md`, `SUBMISSION.md`

## Database

- SQLite `server/prisma/dev.db`; test DB `server/prisma/test.db` reset per run.
- Tables: `User`, `Room`, `Class`, `Session`, `SessionInstructor`, `Member`,
  `Booking`, `BookingEvent`, `MembershipAlertDismissal`.
- Seeded: staff@studio.test, instructor@studio.test, priya@studio.test,
  diego@studio.test; classes Morning Ballet, Power Pilates, Contemporary Flow,
  Sunrise Yoga, Kids Hip Hop. Passwords in `SUBMISSION.md`.
- No schema changes were needed in Goal 2; the `Class` table was created in
  Phase 0.

## Tests executed and results

| Command / check | Result |
|-----------------|--------|
| `npm --prefix server test` | 3 files, **28 tests passed** (auth 10, authorization 7, classes 11) |
| `npm --prefix client run build` | Production build succeeded |
| Browser: staff `/classes` list, five seeded classes | Passed |
| Browser: create "Evening Salsa" → toast + row | Passed |
| Browser: edit capacity 20 → 24 | Passed |
| Browser: archive → confirm dialog → hidden from Active | Passed |
| Browser: Archived filter shows it; restore → Active again | Passed |
| Browser: cancel archive leaves class active | Passed |
| Browser: instructor sidebar has no Classes; direct `/classes` shows Access denied | Passed |
| Browser console errors during class flows | None |

## Known issues / notes

- JWT in `localStorage` and stateless logout remain documented trade-offs.
- Instructors cannot read classes at all (Decision 9); session responses in
  Goal 3+ will embed the class summary they need.
- Archived classes can still be edited in the current UI; this is intentional
  and not restricted by the brief.
- The dashboard is still a role/permissions placeholder until Goal 8.
- PostgreSQL deployment is prepared but not exercised yet.
- Browser accessibility snapshots are truncated in this environment; DOM
  inspection + screenshots are used. Not an app bug.

## Next action

Wait for `NEXT`. Then implement **Goal 3: Sessions inside classes** only —
rooms, session CRUD, duration/capacity defaults with overrides, validation,
staff-only access, class detail view showing its sessions, tests, docs, commit.
