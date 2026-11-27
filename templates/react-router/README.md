# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

Built with React 19, React Router 7, Vite 8 and TypeScript.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

The dev server runs on <http://localhost:__PORT__>.

## Structure

```
src/
  main.tsx         app entry (RouterProvider)
  router.tsx       route table
  layouts/         shared layout with <Outlet />
  pages/           route components
```

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Start the dev server |
| `__PM_RUN__ build` | Build for production into `dist/` |
| `__PM_RUN__ preview` | Preview the production build |
| `__PM_RUN__ typecheck` | Type-check with `tsc --noEmit` |
// @if biome
| `__PM_RUN__ check` | Lint + format check with Biome |
| `__PM_RUN__ check:fix` | Apply Biome fixes and formatting |
// @endif
// @if vitest
| `__PM_RUN__ test` | Run unit tests with Vitest |
// @endif

Created with templatetree on __YEAR__.
