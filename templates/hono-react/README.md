# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

One Worker, two halves:

- **Client** — React 19 + Vite in `src/`, built to static assets.
- **API** — Hono in `worker/index.ts`, mounted at `/api/*`.

`@cloudflare/vite-plugin` runs the Worker inside `workerd` during `vite dev`, so
the frontend and API share the same origin in development and production.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

<http://localhost:__PORT__> serves the app; <http://localhost:__PORT__>/api/health hits the Worker.

// @if drizzle
## Database (D1)

The Worker uses D1 through the `DB` binding in `wrangler.jsonc`; schema in
`worker/db/schema.ts`, client in `worker/db/index.ts`.

```bash
wrangler d1 create __PACKAGE_NAME__-db   # paste the id into wrangler.jsonc
__PM_RUN__ db:generate                   # SQL migrations in drizzle/
__PM_RUN__ db:migrate                    # apply locally
__PM_RUN__ db:migrate:remote             # apply to the deployed database
__PM_RUN__ db:studio                     # browse data in Drizzle Studio
```

`GET /api/notes` reads the `notes` table.
// @endif

## How routing works

`wrangler.jsonc` declares:

- `assets.not_found_handling: "single-page-application"` — unknown paths get `index.html`.
- `assets.run_worker_first: ["/api/*"]` — only API calls reach Hono.

Anything the Worker returns for `/api/*` stays JSON; the client handles routing.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check with runtime info |
| GET | `/api/hello` | Greeting |
| GET | `/api/hello/:name` | Greeting with a name |
// @if drizzle
| GET | `/api/notes` | List notes from D1 (Drizzle) |
// @endif

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Vite dev server with the Worker in `workerd` |
| `__PM_RUN__ build` | Build the client and Worker bundle |
| `__PM_RUN__ preview` | Preview the production build locally |
| `__PM_RUN__ deploy` | Build and `wrangler deploy` |
| `__PM_RUN__ cf-typegen` | Generate binding types into `worker-configuration.d.ts` |
| `__PM_RUN__ typecheck` | Type-check with `tsc --noEmit` |
// @if biome
| `__PM_RUN__ check` | Lint + format check with Biome |
| `__PM_RUN__ check:fix` | Apply Biome fixes and formatting |
// @endif
// @if vitest
| `__PM_RUN__ test` | Run client + Worker tests with Vitest |
// @endif

Add bindings (KV, D1, R2, vars) in `wrangler.jsonc`, mirror them in the `Env`
interface in `worker/index.ts`, and run `__PM_RUN__ cf-typegen` for generated types.

Created with templatetree on __YEAR__.
