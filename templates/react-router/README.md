# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

A React 19 single-page app using React Router 7 (`react-router-dom`) on Vite 8 with
TypeScript. Routes are declared with `createBrowserRouter` and share a layout that
renders a `NavLink` navigation and an `<Outlet />`.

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
    ├── router.tsx          # createBrowserRouter route table
    ├── index.css           # Application styles
    ├── layouts/
    │   └── RootLayout.tsx  # Heading, NavLink navigation, <Outlet />
    └── pages/
        ├── Home.tsx        # "/" page with a counter
        <!-- @if vitest -->
        ├── Home.test.tsx   # Home test with MemoryRouter
        <!-- @endif -->
        ├── About.tsx       # "/about" page
        └── NotFound.tsx    # "*" catch-all 404 page
```

## Routing

`src/router.tsx` declares a single root route with `RootLayout` as its element and
three children: the index route (`Home`), `about`, and a `*` catch-all (`NotFound`).
The layout renders the heading, two `NavLink`s with an active class, and an
`<Outlet />` where the matched child renders.

To add a page, create the component and add it to the `children` array:

```tsx
import Settings from "./pages/Settings.tsx";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <Home /> },
      { path: "about", element: <About /> },
      { path: "settings", element: <Settings /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);
```

Because the route is a child of the layout, it renders inside the layout's
`<Outlet />` and keeps the navigation.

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
and `src/index.css` starts with `@import "tailwindcss";`. Layout and page styles are
plain CSS classes; the Home page adds a Tailwind-styled note.
<!-- @endif -->

<!-- @if vitest -->
## Testing

Vitest uses jsdom and `src/test/setup.ts`. Run the suite with `__PM_RUN__ test` —
Vitest with the jsdom setup. Plain `bun test` starts Bun's built-in runner
instead, which skips that setup, so assertions that touch `document` fail. Because
pages rely on router context, `src/pages/Home.test.tsx` wraps the page in
`MemoryRouter` and asserts the heading.
<!-- @endif -->

## Production build

`__PM_RUN__ build` writes static assets to `dist/`. For client-side routing on a
static host, configure a fallback so unknown paths serve `index.html`; the
`__PM_RUN__ preview` server already does this.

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
