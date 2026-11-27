# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

A full-stack app in one Cloudflare Worker: a Hono API mounted at `/api/*` and a
React 19 SPA served from Workers static assets. Vite 8 with
`@cloudflare/vite-plugin` runs the Worker in `workerd` during `vite dev`, so the
client and API share an origin in development and production.

## Requirements

Bun runs the scripts. Deploying requires a Cloudflare account.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

Open <http://localhost:__PORT__>. `/api` and `/api/*` are handled by the Worker;
everything else is the React app.

## How routing works

`wrangler.jsonc` sets:

- `assets.not_found_handling: "single-page-application"` — unknown paths fall back
  to the SPA's `index.html`.
- `assets.run_worker_first: ["/api", "/api/*"]` — only API requests reach Hono,
  including `/api` itself (which answers with the API's JSON `404`).

The Worker therefore never serves HTML, and the client owns all UI routing.

## Project structure

```text
.
├── index.html              # SPA document
├── package.json
├── tsconfig.json
├── vite.config.ts          # react + cloudflare plugins, optional Tailwind, dev port
├── wrangler.jsonc          # Worker entry, assets config, bindings
<!-- @if biome -->
├── biome.json              # Biome lint and format configuration
<!-- @endif -->
<!-- @if vitest -->
├── vitest.config.ts        # Vitest (jsdom) configuration
<!-- @endif -->
<!-- @if drizzle -->
├── drizzle.config.ts       # drizzle-kit d1-http configuration
├── drizzle/                # SQL migrations created by db:generate
<!-- @endif -->
├── src/
│   ├── App.tsx             # Calls /api/hello, counter, error fallback
<!-- @if vitest -->
│   ├── App.test.tsx        # Client test with a mocked fetch
<!-- @endif -->
│   ├── index.css           # Application styles
│   └── main.tsx            # React entry
├── worker/
<!-- @if drizzle -->
│   ├── db/
│   │   ├── index.ts        # D1-backed Drizzle client
│   │   └── schema.ts       # notes table definition
<!-- @endif -->
<!-- @if vitest -->
│   ├── api.test.ts         # Worker tests via app.request()
<!-- @endif -->
│   └── index.ts            # Hono app and Worker default export
└── .gitignore
```

## API

`worker/index.ts` declares `Env` (`APP_ENV` variable, plus the `DB` binding when
Drizzle is enabled) and returns JSON for missing routes, unhandled errors and
malformed JSON bodies: `404` `{"error":"Not found"}`, `500`
`{"error":"Internal server error"}`, and `400` `{"error":"Invalid JSON body"}`.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Status, runtime and environment |
| GET | `/api/hello` | Greeting used by the client |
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

Add API routes under the `api` Hono instance in `worker/index.ts`; they are mounted
at `/api` automatically. Because of `run_worker_first`, new `/api/*` routes need no
extra configuration, and `/api` alone is handled by the Worker as well.

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Vite dev server with the Worker in `workerd` |
| `__PM_RUN__ build` | Build the client and the Worker bundle |
| `__PM_RUN__ preview` | Preview the production build locally |
| `__PM_RUN__ deploy` | Build and deploy with Wrangler |
| `__PM_RUN__ typecheck` | Type-check client, Worker and config |
| `__PM_RUN__ cf-typegen` | Generate binding types from `wrangler.jsonc` |
<!-- @if biome -->
| `__PM_RUN__ check` | Run Biome lint and format checks |
| `__PM_RUN__ check:fix` | Apply Biome fixes and formatting |
| `__PM_RUN__ lint` | Run Biome lint only |
| `__PM_RUN__ format` | Format files with Biome |
<!-- @endif -->
<!-- @if vitest -->
| `__PM_RUN__ test` | Run client and Worker tests |
| `__PM_RUN__ test:watch` | Run Vitest in watch mode |
<!-- @endif -->
<!-- @if drizzle -->
| `__PM_RUN__ db:generate` | Generate SQL migrations from the schema |
| `__PM_RUN__ db:migrate` | Apply migrations to the local D1 database |
| `__PM_RUN__ db:migrate:remote` | Apply migrations to the deployed database |
| `__PM_RUN__ db:push` | Push schema changes with Drizzle Kit |
| `__PM_RUN__ db:studio` | Open Drizzle Studio |
<!-- @endif -->

<!-- @if drizzle -->
## Database (D1)

The add-on adds a `d1_databases` entry to `wrangler.jsonc`: binding `DB`, database
name `__PACKAGE_NAME__-db`, placeholder `database_id`, and migrations directory
`drizzle`. `worker/db/index.ts` exposes `createDb` and derives the `D1` type from
Drizzle; `worker/db/schema.ts` defines the `notes` table.

Create the database once, then paste the returned ID into `database_id`:

```bash
wrangler d1 create __PACKAGE_NAME__-db
```

Generate and apply migrations locally while developing, then apply them remotely
when releasing:

```bash
__PM_RUN__ db:generate
__PM_RUN__ db:migrate
__PM_RUN__ db:migrate:remote
```

`drizzle.config.ts` uses the `d1-http` driver for `db:push` and `db:studio`, and
reads `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_DATABASE_ID` and `CLOUDFLARE_D1_TOKEN`
from the environment. To add a table, define it in `worker/db/schema.ts`, generate a
migration, apply it, and add a route under `api` that uses `createDb(c.env.DB)`.
<!-- @endif -->

<!-- @if tailwind -->
## Styling

Tailwind CSS v4 is wired through the `@tailwindcss/vite` plugin in `vite.config.ts`
and the `@import "tailwindcss";` line in `src/index.css`. The client build and the
Worker dev server both pick up the plugin.
<!-- @endif -->

<!-- @if vitest -->
## Testing

Vitest runs client and Worker tests in one suite. `src/App.test.tsx` mocks `fetch`
to cover the greeting and the API failure fallback; `worker/api.test.ts` exercises
the Hono app through `app.request`. Client tests run in jsdom with
`src/test/setup.ts`; the Worker tests need no runtime.
<!-- @endif -->

## Deploy

```bash
__PM_RUN__ deploy
```

This builds the client and Worker, then deploys with Wrangler. Keep the `Env`
interface in `worker/index.ts` in sync with bindings added to `wrangler.jsonc`, and
run `__PM_RUN__ cf-typegen` after changing bindings: it writes the git-ignored
`worker-configuration.d.ts`, which `tsconfig.json` includes so `typecheck` sees the
generated types. Secrets are set with `wrangler secret put NAME`.

<!-- @if tanstack-query, shadcn, zustand, jotai, tanstack-table, motion -->
## Client add-ons

<!-- @if tanstack-query -->
### TanStack Query

`src/providers.tsx` wraps the app in a `QueryClientProvider` (mounted in
`src/main.tsx`) using the shared client from `src/lib/query-client.ts`. Use
`useQuery` / `useMutation` from `@tanstack/react-query`; devtools are included.
<!-- @endif -->

<!-- @if shadcn -->
### shadcn/ui

`components.json`, the `cn()` helper in `src/lib/utils.ts`, theme tokens in
`src/shadcn.css` (imported by `src/index.css`) and a `Button` in
`src/components/ui/button.tsx` are ready to use. The `@/*` alias points at `src/`.
Add more components with `bunx shadcn@latest add card`.
<!-- @endif -->

<!-- @if zustand -->
### Zustand

A typed store lives in `src/store/counter.ts` (`useCounterStore`). Read `count`,
call `increment()` or `reset()` from any component.
<!-- @endif -->

<!-- @if jotai -->
### Jotai

Atomic state lives in `src/store/atoms.ts`: `countAtom`, `incrementAtom` and
`resetAtom`. Use `useAtom(countAtom)` with `useSetAtom(incrementAtom)`.
<!-- @endif -->

<!-- @if tanstack-table -->
### TanStack Table

`src/components/example-table.tsx` renders a sortable table with TanStack Table 8.
Click a header to sort; replace the sample data and columns with your own.
<!-- @endif -->

<!-- @if motion -->
### Motion

`src/components/motion-card.tsx` animates with `motion/react` using initial,
animate and hover states.
<!-- @endif -->
<!-- @endif -->

<!-- @if cors, zod-validation, openapi, better-auth -->
## Optional add-ons

<!-- @if cors -->
### CORS

Cross-origin middleware is enabled for the API. Workers use permissive same-origin
defaults; `CORS_ORIGIN` is supported only by Node servers.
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
