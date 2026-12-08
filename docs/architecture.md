# Architecture

> Living document. Updated at the end of every milestone. This revision covers
> Phase 0 (project setup) and Goal 1 (accounts and roles).

## Moving pieces

| Piece | Technology | Responsibility | Runs where |
|-------|------------|----------------|------------|
| Browser app | React 19 + Vite 6, Tailwind CSS 4, React Router 7, Axios | Renders login, the role-aware shell, and staff account management. Holds the JWT and attaches it to API calls. | Static build; Vite dev server on `localhost:5173` in development, static hosting in production |
| HTTP API | Node.js 26 + Express 4 (ES modules) | Authentication, authorisation, validation, business rules, all database access. | `localhost:4000` in development, a Node host in production |
| Data access | Prisma 6 | Typed queries, schema management, transactions (used from Goal 4 onward). | Inside the API process |
| Database | SQLite in development; PostgreSQL for deployment | Durable relational storage with foreign keys and transactions. | Local file `server/prisma/dev.db`; managed Postgres in production |
| Auth | JWT (HS256) + bcrypt (bcryptjs) | Stateless bearer tokens, password hashing. | Token issued and verified by the API |

```
Browser (React SPA)
  │  HTTPS JSON + Bearer token
  ▼
Express API  ──►  Prisma Client  ──►  SQLite (dev) / PostgreSQL (prod)
  │
  └─ auth middleware: verify JWT, reload user + role from DB
```

### Why the API owns every rule

The SPA hides navigation and actions that a role cannot use, but that is only a
usability measure. Every endpoint re-checks the authenticated user's role from
the database on each request (`requireAuth` → `requireRole`), and every mutation
is validated again on the server with Zod. A direct HTTP request with an
instructor token to a staff-only endpoint returns `403 FORBIDDEN`; this is
covered by an automated test.

## Implemented modules

| Module | Status | Notes |
|--------|--------|-------|
| Accounts and roles | Complete | Staff-only account administration; instructor access denied server-side |
| Classes | Complete | Create, view, edit, archive, restore; archived classes filtered out by default |

## Request path: signing in and opening the staff-only team screen

1. `LoginPage` posts `{ email, password }` to `POST /api/auth/login` through the
   shared Axios client.
2. Express applies CORS, JSON parsing and the login rate limiter, then Zod
   normalises the email and validates the body.
3. `auth.service.authenticate` looks the account up by email and runs a bcrypt
   comparison. Unknown emails are compared against a dummy hash so timing does
   not disclose whether an account exists. Failure returns a generic `401`.
4. On success the service signs a 12-hour JWT containing the user id and role.
   The response contains the token and a sanitised user object (never the hash).
5. The browser stores the token in `localStorage`, updates `AuthContext`, and
   React Router renders the dashboard. The request interceptor attaches
   `Authorization: Bearer <token>` to later calls.
6. Navigating to `/team` becomes `GET /api/users`. `requireAuth` verifies the
   signature and expiry, then reloads the user from the database so a changed
   role or deleted account takes effect immediately. `requireRole('STAFF')`
   allows or rejects the request. Prisma returns the rows, the service strips
   fields down to the safe shape, and the table renders.
7. If the API returns `401` for any non-login request, the Axios interceptor
   clears the token and emits an event; `AuthContext` signs the UI out and the
   protected route sends the browser to `/login`.

## Request path: creating and archiving a class

1. Staff open `/classes`. The page requests `GET /api/classes?status=active`.
   The router's staff guard hides the screen from instructors, and the API
   independently rejects an instructor token with `403`.
2. "New class" posts the form to `POST /api/classes`. Zod validates title,
   description, discipline, duration (5–480) and capacity (1–1000), rejecting
   unknown fields so `archived` cannot be set directly.
3. `class.service.createClass` writes one row and returns it with a session
   count. The React page refetches the active list so the table reflects the
   server, not an optimistic guess.
4. Archiving posts to `/api/classes/:id/archive`. The service flips `archived`
   and stamps `archivedAt`; it never touches `Session` or `Booking` rows. The
   default list query filters `archived: false`, while
   `?status=archived` and `?status=all` expose archived templates to staff.
5. Restore clears the flag and timestamp. Repeated archive/restore actions
   return `409` with a specific error code (`ALREADY_ARCHIVED` / `NOT_ARCHIVED`).

## Security notes

- bcrypt cost factor 12; passwords are never logged or returned.
- JWT secret is read from environment variables, must be at least 32 characters,
  and the process refuses to start in production with the development secret.
- Login is rate limited (10 attempts per 15 minutes per IP by default).
- Helmet sets standard security headers; CORS only allows configured origins.
- Role checks are server-side and read from the database, not trusted from the
  token payload.
- Validation errors and unexpected errors are normalised into a stable JSON
  error envelope. Internal error detail is hidden in production.

## What was deliberately not built

- **Self-service registration.** Accounts are created by studio staff, which
  matches how a studio actually onboards employees. There is no public sign-up.
- **Server-side token revocation.** Logout is a client-side discard of a
  stateless JWT. A denylist or refresh-token rotation is the next step if
  immediate revocation became a requirement; the trade-off is recorded in
  `docs/decisions.md`.
- **Password reset by email.** No email provider is configured, and inventing
  one would be fake functionality.
- **Multi-tenant studios.** The schema assumes one studio.
- **Native mobile app and offline mode.**
- Stretch ideas from the brief (payments, reminders, public schedule, payroll)
  are out of scope until all ten mandatory goals are complete.
- Session scheduling, bookings, co-instructors, search, recurring generation,
  analytics, booking history and membership alerts are not implemented yet;
  they arrive in Goals 3–10. Their tables already exist (see `docs/schema.md`).
