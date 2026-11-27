# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

Hono worker for Cloudflare Workers, configured with Wrangler.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

Wrangler serves the worker on <http://localhost:__PORT__>.

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Run the worker locally with Wrangler |
| `__PM_RUN__ deploy` | Deploy to Cloudflare |
| `__PM_RUN__ cf-typegen` | Generate binding types into `worker-configuration.d.ts` |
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

Bindings are declared in `wrangler.jsonc`; add secrets with `wrangler secret put NAME`.

Created with templatetree on __YEAR__.
