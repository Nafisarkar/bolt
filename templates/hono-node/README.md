# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

A Hono 4 API server running on Node through `@hono/node-server`, written in
TypeScript. Routes live in `src/app.ts`, separate from the listener in
`src/index.ts`, so they can be tested without opening a port.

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
<!-- @if openapi -->
| GET | `/api/items` | Documented sample route |
| GET | `/api/doc` | OpenAPI 3.1 document |
<!-- @endif -->
<!-- @if better-auth -->
| GET, POST | `/api/auth/*` | Better Auth endpoints |
<!-- @endif -->
<!-- @if drizzle -->
| GET | `/api/notes` | All rows from the notes table |
<!-- @endif -->

Unknown routes return a JSON `404`. Malformed JSON bodies return a JSON `400`, and
any other `HTTPException` keeps its own status, body and headers (`401`, `403`,
`422`, ...). Unexpected errors are logged and answered with a JSON `500`.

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
    ├── app.ts              # Hono app: logger, routes, 404 and error handlers
    <!-- @if vitest -->
    ├── app.test.ts         # Request-level tests via app.request()
    <!-- @endif -->
    <!-- @if drizzle -->
    ├── db/
    │   ├── index.ts        # better-sqlite3 connection and Drizzle client
    │   └── schema.ts       # notes table definition
    <!-- @endif -->
    └── index.ts            # Reads PORT and starts the Node server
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
Tests in `src/app.test.ts` call `app.request(...)` directly, so no listener or port
is needed. Add cases next to the existing `/health` and `/api/hello/:name` tests.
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

<!-- @if cors, rate-limit, zod-validation, openapi, better-auth -->
## Optional add-ons

<!-- @if cors -->
### CORS

Cross-origin middleware is enabled for `/api/*`. `CORS_ORIGIN` (Node servers only)
accepts a comma-separated allow-list; entries are trimmed and trailing slashes are
ignored, so `CORS_ORIGIN=http://localhost:5173/, https://app.example` works as
expected. With no `CORS_ORIGIN` every origin is allowed (`*`). The middleware runs
before the body-size limit, so `413` responses keep their CORS headers.
<!-- @endif -->

<!-- @if rate-limit -->
### Rate limiting

API requests are limited to 60 per minute per client using an in-memory store.
Throttled requests get `429` with a JSON body `{ "error": "Too many requests" }`
plus the standard `ratelimit`, `ratelimit-policy` and `retry-after` headers.
<!-- @endif -->

<!-- @if zod-validation -->
### Request validation

`POST /api/validate` validates its JSON body with Zod and returns `400` with
`{ "error": "Invalid body", "issues": [...] }` when the payload is invalid.
<!-- @endif -->

<!-- @if openapi -->
### OpenAPI

Routes built with `@hono/zod-openapi`. The generated specification is served at
`/api/doc`; `GET /api/items` is a documented sample route.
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
