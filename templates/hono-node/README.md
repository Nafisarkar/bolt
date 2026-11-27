# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

Hono API server running on Node via `@hono/node-server`, with routes split from the server bootstrap (`src/app.ts` vs `src/index.ts`) so they stay testable.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

The API runs on <http://localhost:__PORT__>.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | Service info |
| GET | `/health` | Health check |
| GET | `/api/hello/:name` | Greeting |

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Start with watch mode |
| `__PM_RUN__ start` | Start once |
| `__PM_RUN__ build` | Bundle to `dist/` |
| `__PM_RUN__ typecheck` | Type-check with `tsc --noEmit` |
// @if eslint
| `__PM_RUN__ lint` | Lint with ESLint |
// @endif
// @if prettier
| `__PM_RUN__ format` | Format with Prettier |
// @endif
// @if vitest
| `__PM_RUN__ test` | Run tests with Vitest |
// @endif

Created with templatetree on __YEAR__.
