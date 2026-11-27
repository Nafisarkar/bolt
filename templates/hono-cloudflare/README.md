# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

Hono worker for Cloudflare Workers, configured with Wrangler.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

Wrangler serves the worker on <http://localhost:__PORT__>.

// @if drizzle
## Database (D1)

D1 through the `DB` binding declared in `wrangler.jsonc`; schema in
`src/db/schema.ts`, client in `src/db/index.ts`.

```bash
wrangler d1 create __PACKAGE_NAME__-db   # paste the id into wrangler.jsonc
__PM_RUN__ db:generate                   # SQL migrations in drizzle/
__PM_RUN__ db:migrate                    # apply locally
__PM_RUN__ db:migrate:remote             # apply to the deployed database
__PM_RUN__ db:studio                     # browse data in Drizzle Studio
```

`GET /api/notes` reads the `notes` table.
// @endif

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Run the worker locally with Wrangler |
| `__PM_RUN__ deploy` | Deploy to Cloudflare |
| `__PM_RUN__ cf-typegen` | Generate binding types into `worker-configuration.d.ts` |
| `__PM_RUN__ typecheck` | Type-check with `tsc --noEmit` |
// @if biome
| `__PM_RUN__ check` | Lint + format check with Biome |
| `__PM_RUN__ check:fix` | Apply Biome fixes and formatting |
// @endif
// @if vitest
| `__PM_RUN__ test` | Run tests with Vitest |
// @endif

Bindings are declared in `wrangler.jsonc`; add secrets with `wrangler secret put NAME`.

Created with templatetree on __YEAR__.
