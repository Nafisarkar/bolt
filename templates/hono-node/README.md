# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

Hono API server running on Node via `@hono/node-server`, with routes split from the server bootstrap (`src/app.ts` vs `src/index.ts`) so they stay testable.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

The API runs on <http://localhost:__PORT__>.

// @if drizzle
## Database

Drizzle ORM on SQLite via `better-sqlite3`: schema in `src/db/schema.ts`, client in
`src/db/index.ts`, local database file in `data/` (gitignored).

```bash
__PM_RUN__ db:generate   # SQL migrations in drizzle/
__PM_RUN__ db:migrate    # apply them
__PM_RUN__ db:push       # or push the schema directly, no migration files
__PM_RUN__ db:studio     # browse data in Drizzle Studio
```

`GET /api/notes` reads the `notes` table.
// @endif

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | Service info |
| GET | `/health` | Health check |
| GET | `/api/hello/:name` | Greeting |
// @if drizzle
| GET | `/api/notes` | List notes (Drizzle) |
// @endif

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Start with watch mode |
| `__PM_RUN__ start` | Start once |
| `__PM_RUN__ build` | Bundle to `dist/` |
| `__PM_RUN__ typecheck` | Type-check with `tsc --noEmit` |
// @if biome
| `__PM_RUN__ check` | Lint + format check with Biome |
| `__PM_RUN__ check:fix` | Apply Biome fixes and formatting |
// @endif
// @if vitest
| `__PM_RUN__ test` | Run tests with Vitest |
// @endif

Created with templatetree on __YEAR__.
