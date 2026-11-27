# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

An Express 5 API server written in TypeScript, developed with Bun. The app is
created in `src/app.ts` and started in `src/index.ts`, so routes can be tested
without opening a network port.

## Requirements

The dev, start and build scripts are Bun-based (`bun --watch`, `bun build`).

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

The server listens at <http://localhost:__PORT__> (3000 by default) and restarts on
save.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | Service name and greeting |
| GET | `/health` | Status and process uptime |
| GET | `/api/hello/:name` | Greeting for the given name |
<!-- @if zod-validation -->
| POST | `/api/validate` | Zod-validated body echo |
<!-- @endif -->
<!-- @if better-auth -->
| GET, POST | `/api/auth/*` | Better Auth endpoints |
<!-- @endif -->
<!-- @if drizzle -->
| GET | `/api/notes` | All rows from the notes table |
<!-- @endif -->

`src/app.ts` wires middleware in order: CORS, the `/api` rate limiter, the
Better Auth mount (above `express.json()` so auth keeps the raw body), then JSON
body parsing, then the routes. Unknown routes get a JSON `404`; the trailing error
handler returns JSON `400` for malformed JSON, JSON `413` for bodies over 100 kB,
and logs unexpected errors before replying with a generic JSON `500`. Express 5
forwards rejected async handlers to that error handler.

## Project structure

```text
.
├── package.json
├── tsconfig.json
├── .env.example            # PORT template; Bun loads .env automatically
<!-- @if biome -->
├── biome.json              # Biome lint and format configuration
<!-- @endif -->
<!-- @if drizzle -->
├── drizzle.config.ts       # drizzle-kit SQLite configuration
├── drizzle/                # SQL migrations created by db:generate
<!-- @endif -->
└── src/
    ├── app.ts              # express.json(), routes, 404 and error handlers
    <!-- @if vitest -->
    ├── app.test.ts         # Supertest tests against the exported app
    <!-- @endif -->
    <!-- @if drizzle -->
    ├── db/
    │   ├── index.ts        # better-sqlite3 connection and Drizzle client
    │   └── schema.ts       # notes table definition
    <!-- @endif -->
    └── index.ts            # Reads PORT and calls app.listen()
```

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Start with Bun watch mode |
| `__PM_RUN__ start` | Start once with Bun |
| `__PM_RUN__ build` | Bundle to `dist/` for Node |
| `__PM_RUN__ typecheck` | Type-check with `tsc --noEmit` |
<!-- @if biome -->
| `__PM_RUN__ check` | Run Biome lint and format checks |
| `__PM_RUN__ check:fix` | Apply Biome fixes and formatting |
| `__PM_RUN__ lint` | Run Biome lint only |
| `__PM_RUN__ format` | Format files with Biome |
<!-- @endif -->
<!-- @if vitest -->
| `__PM_RUN__ test` | Run the Vitest suite once |
| `__PM_RUN__ test:watch` | Run Vitest in watch mode |
<!-- @endif -->
<!-- @if better-auth -->
| `__PM_RUN__ auth:secret` | Generate a Better Auth secret |
| `__PM_RUN__ auth:migrate` | Create the auth tables in `data/auth.db` |
<!-- @endif -->
<!-- @if drizzle -->
| `__PM_RUN__ db:generate` | Generate SQL migrations from the schema |
| `__PM_RUN__ db:migrate` | Apply generated migrations |
| `__PM_RUN__ db:push` | Push schema changes without migration files |
| `__PM_RUN__ db:studio` | Open Drizzle Studio |
<!-- @endif -->

<!-- @if vitest -->
Tests in `src/app.test.ts` use Supertest against the exported `app`, so no port is
needed. Add cases next to the existing `/health` and `/api/hello/:name` tests.
<!-- @endif -->

## Configuration

`.env.example` contains `PORT=__PORT__`. Copy it to `.env` and adjust the value; Bun
loads `.env` automatically. When `PORT` is unset the server falls back to `__PORT__`.
<!-- @if drizzle, better-auth -->
SQLite files under `data/` are relative to the process working directory. Run from
the project root, or configure `DATABASE_FILE` (Drizzle) and `BETTER_AUTH_URL`
(Better Auth) for your setup.
<!-- @endif -->

<!-- @if drizzle -->
`DATABASE_FILE` overrides the default SQLite path `data/app.db`. The `data/`
directory and database files are gitignored.
<!-- @endif -->

<!-- @if drizzle -->
## Database

The Drizzle add-on uses SQLite through `better-sqlite3`. `src/db/schema.ts` defines
the `notes` table; `src/db/index.ts` creates the directory, opens the database and
exports the typed client. Migrations are generated into `drizzle/` by
`db:generate` and should be committed. The database path is relative to the process
working directory, so run from the project root or set `DATABASE_FILE`.

After editing the schema, either generate and apply a migration, or push the schema
directly:

```bash
__PM_RUN__ db:generate
__PM_RUN__ db:migrate
```

To add a table: define it in `src/db/schema.ts`, run the two commands above, then
import the table and the shared `db` client in `src/app.ts` to expose routes for it.
<!-- @endif -->

## Production

`__PM_RUN__ build` bundles the server to `dist/index.js` with Node as the target. Run
it with `node dist/index.js` (or `bun dist/index.js`) with `PORT` set as needed.

<!-- @if cors, rate-limit, zod-validation, better-auth -->
## Optional add-ons

<!-- @if cors -->
### CORS

App-wide CORS middleware runs first, ahead of the rate limiter, auth mounting and
body parsing, so preflight requests (including `/api/auth/*` when Better Auth is
enabled) succeed and every response (including `413` and `429`) carries the CORS
headers. `CORS_ORIGIN` accepts a comma-separated allow-list; entries are trimmed and
trailing slashes are ignored, so
`CORS_ORIGIN=http://localhost:5173/, https://app.example` works as expected. With no
`CORS_ORIGIN` every origin is reflected, so no request ever receives a comma-joined
`Access-Control-Allow-Origin` value.
<!-- @endif -->

<!-- @if rate-limit -->
### Rate limiting

`/api` requests — including `/api/auth/*` — are limited to 60 per minute per client
using an in-memory store. Throttled requests get `429` with a JSON body
`{ "error": "Too many requests" }` plus the standard `RateLimit`,
`RateLimit-Policy` and `Retry-After` headers.
<!-- @endif -->

<!-- @if zod-validation -->
### Request validation

`POST /api/validate` validates its JSON body with Zod and returns `400` with
`{ "error": "Invalid body", "issues": [...] }` when the payload is invalid.
<!-- @endif -->

<!-- @if better-auth -->
### Better Auth

Email/password auth is mounted at `/api/auth/*` and stores users in
`data/auth.db` (relative to the process working directory). Run from the project
root and set `BETTER_AUTH_URL` to the app's reachable base URL. Set
`BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` in `.env`, then
create the auth tables:

```bash
__PM_RUN__ auth:secret   # prints a secret to paste into .env
__PM_RUN__ auth:migrate  # creates user, session, account and verification tables
```
<!-- @endif -->
<!-- @endif -->

Created with bolt on __YEAR__.
