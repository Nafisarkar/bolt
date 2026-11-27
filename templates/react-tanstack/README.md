# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

React 19 + TanStack Router 1 + Vite 8, with code-based routes that keep every
`to` prop type-checked.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

The dev server runs on <http://localhost:__PORT__>.

## Structure

```
src/
  main.tsx           RouterProvider entry
  router.tsx         route tree + type registration
  routes/__root.tsx  layout with <Outlet />
  routes/index.tsx   "/"
  routes/about.tsx   "/about"
  routes/not-found.tsx
```

Add a route by creating a component in `src/routes/`, then:

```ts
const contactRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/contact",
  component: Contact,
});
```

and add it to `rootRoute.addChildren([...])`.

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
