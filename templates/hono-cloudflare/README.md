# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

A Hono 4 Worker for Cloudflare Workers, in TypeScript, with Wrangler 4 for local
development and deploys. `src/index.ts` exports the Hono app as the Worker's default
export.

## Requirements

Bun runs the scripts; Wrangler is used for local dev and deploys. Deploying requires
a Cloudflare account.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

Wrangler serves the Worker at <http://localhost:__PORT__>; the port comes from
`dev.port` in `wrangler.jsonc`.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | Worker name, greeting and runtime |
| GET | `/health` | Status check |
| GET | `/api/hello/:name` | Greeting for the given name |
<!-- @if zod-validation -->
| POST | `/api/validate` | Zod-validated body echo |
<!-- @endif -->
<!-- @if openapi -->
| GET | `/api/items` | Documented sample route |
| GET | `/api/doc` | OpenAPI 3.1 document |
<!-- @endif -->
<!-- @if drizzle -->
| GET | `/api/notes` | All rows from the D1 notes table |
<!-- @endif -->

Unknown routes return a JSON `404`, unhandled errors return a JSON `500`, and a
malformed JSON request body is answered with a JSON `400`
(`{ "error": "Invalid JSON body" }`) instead of a plain-text error.

## Project structure

```text
.
├── package.json
├── tsconfig.json
├── wrangler.jsonc          # Worker entry, compatibility date, bindings
<!-- @if biome -->
├── biome.json              # Biome lint and format configuration
<!-- @endif -->
<!-- @if drizzle -->
├── drizzle.config.ts       # drizzle-kit d1-http configuration
├── drizzle/                # SQL migrations created by db:generate
<!-- @endif -->
├── src/
<!-- @if drizzle -->
│   ├── db/
│   │   ├── index.ts        # D1-backed Drizzle client
│   │   └── schema.ts       # notes table definition
<!-- @endif -->
<!-- @if vitest -->
│   ├── index.test.ts       # Tests via app.request()
<!-- @endif -->
│   └── index.ts            # Hono app and Worker default export
└── .gitignore
```

`src/index.ts` exports `Env` (the vars and bindings the Worker reads), registers the
routes, and installs the JSON `notFound`/`onError` handlers. `wrangler.jsonc` sets the
Worker name, points `main` at `src/index.ts`, pins the compatibility date, sets the
local dev port and enables observability.

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Run the Worker locally with Wrangler |
| `__PM_RUN__ deploy` | Deploy the Worker to Cloudflare |
| `__PM_RUN__ typecheck` | Type-check the source |
| `__PM_RUN__ cf-typegen` | Generate binding types from `wrangler.jsonc` |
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
<!-- @if drizzle -->
| `__PM_RUN__ db:generate` | Generate SQL migrations from the schema |
| `__PM_RUN__ db:migrate` | Apply migrations to the local D1 database |
| `__PM_RUN__ db:migrate:remote` | Apply migrations to the deployed database |
| `__PM_RUN__ db:push` | Push schema changes with Drizzle Kit |
| `__PM_RUN__ db:studio` | Open Drizzle Studio |
<!-- @endif -->

<!-- @if vitest -->
## Testing

`src/index.test.ts` calls `app.request(...)`, which exercises the Hono app without a
Worker runtime. Bindings can be passed as the third argument if a test needs them.
<!-- @endif -->

## Bindings and secrets

Add environment variables under `vars` and bindings such as KV namespaces in
`wrangler.jsonc`; the file contains commented examples. Set deployed secrets with:

```bash
wrangler secret put NAME
```

After changing bindings, run `__PM_RUN__ cf-typegen` to regenerate their types. It
writes `worker-configuration.d.ts`, which is git-ignored and included by
`tsconfig.json`, so the generated types are available to `__PM_RUN__ typecheck`.
List the vars and bindings the Worker reads in the `Env` interface in
`src/index.ts` to type `c.env`.

<!-- @if drizzle -->
## Database (D1)

The add-on adds a `d1_databases` entry to `wrangler.jsonc`: binding `DB`, database
name `__PACKAGE_NAME__-db`, placeholder `database_id`, and migrations directory
`drizzle`. `src/db/index.ts` exposes `createDb` and derives the `D1` type from
Drizzle; `src/db/schema.ts` defines the `notes` table, and `GET /api/notes` reads it.

Create the database once, then paste the returned ID into `database_id`:

```bash
wrangler d1 create __PACKAGE_NAME__-db
```

Generate and apply migrations locally while developing, then apply them to the
deployed database when releasing:

```bash
__PM_RUN__ db:generate
__PM_RUN__ db:migrate
__PM_RUN__ db:migrate:remote
```

`drizzle.config.ts` uses the `d1-http` driver for `db:push` and `db:studio`, and
reads `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_DATABASE_ID` and `CLOUDFLARE_D1_TOKEN`
from the environment. To add a table, define it in `src/db/schema.ts`, generate a
migration, and apply it to both databases.
<!-- @endif -->

## Deploy

```bash
__PM_RUN__ deploy
```

<!-- @if cors, zod-validation, openapi, better-auth -->
## Optional add-ons

<!-- @if cors -->
### CORS

Cross-origin middleware is enabled for `/api/*`. `CORS_ORIGIN` is read from the
Worker environment, so add it as a `vars` entry in `wrangler.jsonc` (or in
`.dev.vars` for local runs). It accepts a comma-separated allow-list; entries are
trimmed and trailing slashes are stripped, e.g.
`"CORS_ORIGIN": "https://app.example.com, https://staging.example.com/"`. When the
list is empty or unset, every origin is allowed (`*`).
<!-- @endif -->

<!-- @if zod-validation -->
### Request validation

`POST /api/validate` validates its JSON body with Zod. An invalid payload returns
`400` with `{ "error": "Invalid body", "issues": [...] }`, where `issues` is the
Zod error list; a body that is not valid JSON returns `400` with
`{ "error": "Invalid JSON body" }`.
<!-- @endif -->

<!-- @if openapi -->
### OpenAPI

Routes built with `@hono/zod-openapi`. The generated specification is served at
`/api/doc`; `GET /api/items` is a documented sample route.
<!-- @endif -->

<!-- @if better-auth -->
### Better Auth

Email/password auth is mounted at `/api/auth/*` and stores users in
`data/auth.db`. Set `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` in `.env`, then
create the auth tables:

```bash
__PM_RUN__ auth:secret   # prints a secret to paste into .env
__PM_RUN__ auth:migrate  # creates user, session, account and verification tables
```
<!-- @endif -->
<!-- @endif -->

Created with bolt on __YEAR__.
