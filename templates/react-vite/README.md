# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

A React 19 single-page app built with Vite 8 and TypeScript. One strict tsconfig, a
minimal entry (`src/main.tsx`), a landing page, and plain CSS. Biome, Tailwind CSS
and Vitest are available as add-ons and disappear cleanly when not selected.

## Requirements

Bun is used for the dev/build scripts. If `bun` is not on your PATH, install it first.

## Getting started

```bash
__PM__ install
__PM_RUN__ dev
```

Open <http://localhost:__PORT__> (the default is port 5173). The dev server reloads on
save.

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
    ├── main.tsx            # StrictMode and createRoot entry
    ├── App.tsx             # Landing page
    ├── index.css           # Application styles
    <!-- @if vitest -->
    ├── App.test.tsx        # App heading test
    ├── test/
    │   └── setup.ts        # Testing Library matcher setup
    <!-- @endif -->
    └── vite-env.d.ts       # Vite client types
```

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
and `src/index.css` starts with `@import "tailwindcss";`. The demo card in
`src/App.tsx` and the landing styles are scoped plain CSS classes, so the page looks the same with or without Tailwind selected.
<!-- @endif -->

<!-- @if vitest -->
## Testing

Vitest runs in jsdom with `src/test/setup.ts` loaded. Run the suite with
`__PM_RUN__ test` — Vitest with the jsdom setup. Plain `bun test` starts Bun's
built-in runner instead, which skips that setup, so assertions that touch
`document` fail. `src/App.test.tsx` renders `App` and asserts the heading. The
Vite config stays test-free; Vitest reads `vitest.config.ts` instead.
<!-- @endif -->

## Production build

`__PM_RUN__ build` writes static assets to `dist/`. Serve them with
`__PM_RUN__ preview` locally, or copy `dist/` to any static host.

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
