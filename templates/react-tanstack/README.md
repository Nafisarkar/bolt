# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

A React 19 single-page app using TanStack Router 1 (`@tanstack/react-router`) on
Vite 8 with TypeScript. Routes are code-based: no file-based codegen and no router
plugin. The router instance is registered as a type, so `<Link to="...">` props are
checked by TypeScript.

## Requirements

Bun is used for the dev/build scripts. If `bun` is not on your PATH, install it first.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

Open <http://localhost:__PORT__> (the default is port 5173).

## Project structure

```text
.
├── index.html              # HTML shell; loads src/main.tsx
├── package.json            # Dependencies and scripts
├── tsconfig.json           # Strict TypeScript settings
├── vite.config.ts          # React plugin, optional Tailwind plugin, dev port
<!-- @if biome -->
├── biome.json              # Biome lint and format configuration
<!-- @endif -->
<!-- @if vitest -->
├── vitest.config.ts        # Vitest (jsdom) configuration
<!-- @endif -->
└── src/
    ├── main.tsx            # RouterProvider entry
    ├── router.tsx          # Route tree, router instance, type registration
    ├── index.css           # Application styles
    └── routes/
        ├── __root.tsx      # Heading, typed <Link> navigation, <Outlet />
        ├── index.tsx       # "/" page with a counter
        <!-- @if vitest -->
        ├── index.test.tsx  # Home route test
        <!-- @endif -->
        ├── about.tsx       # "/about" page
        └── not-found.tsx   # notFoundComponent for unmatched URLs
```

## Routing

`src/router.tsx` builds the tree with `createRootRoute` and `createRoute`, combines
the children with `routeTree = rootRoute.addChildren([...])`, and creates the router
with `defaultPreload: "intent"`. A `declare module "@tanstack/react-router"` block
registers `router: typeof router`, which is what makes route paths type-safe.

The root route uses `src/routes/__root.tsx` as its component and
`src/routes/not-found.tsx` as `notFoundComponent`. The layout renders the heading,
navigation with `activeProps`, and an `<Outlet />` for the active route.

To add a page, create the component in `src/routes/`, declare a route, and add it to
the tree:

```ts
// src/router.tsx
import Contact from "./routes/contact.tsx";

const contactRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/contact",
  component: Contact,
});

const routeTree = rootRoute.addChildren([indexRoute, aboutRoute, contactRoute]);
```

No generated route files are involved — the route tree is the single source of truth.

## Scripts

| Command | Description |
| --- | --- |
| `__PM_RUN__ dev` | Start the Vite development server |
| `__PM_RUN__ build` | Build production assets into `dist/` |
| `__PM_RUN__ preview` | Serve the production build locally |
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

<!-- @if tailwind -->
## Styling

Tailwind CSS v4 is wired through the `@tailwindcss/vite` plugin in `vite.config.ts`,
and `src/index.css` starts with `@import "tailwindcss";`. The Home page includes a
Tailwind-styled note next to the plain CSS layout styles.
<!-- @endif -->

<!-- @if vitest -->
## Testing

Vitest uses jsdom and `src/test/setup.ts`. Run the suite with `__PM_RUN__ test` —
Vitest with the jsdom setup. Plain `bun test` starts Bun's built-in runner
instead, which skips that setup, so assertions that touch `document` fail.
`src/routes/index.test.tsx` renders the Home component directly and asserts its
heading; components that use router hooks would need a router context.
<!-- @endif -->

## Production build

`__PM_RUN__ build` writes static assets to `dist/`. Configure your host to fall back
to `index.html` for unknown paths so client-side routes keep working on refresh.

<!-- @if tanstack-query, shadcn, zustand, jotai, tanstack-table, motion -->
## Optional add-ons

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

Created with bolt on __YEAR__.
