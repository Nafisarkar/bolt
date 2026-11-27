# __PROJECT_TITLE__

__PROJECT_DESCRIPTION__

A React 19 single-page app built with Vite 8 and TypeScript. One strict tsconfig, a
minimal entry (`src/main.tsx`), a demo component, and plain CSS. Biome, Tailwind CSS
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
    ├── App.tsx             # Counter demo component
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
`src/App.tsx` uses utility classes; the rest of the stylesheet is plain CSS.
<!-- @endif -->

<!-- @if vitest -->
## Testing

Vitest runs in jsdom with `src/test/setup.ts` loaded. `src/App.test.tsx` renders
`App` and asserts the heading. The Vite config stays test-free; Vitest reads
`vitest.config.ts` instead.
<!-- @endif -->

## Production build

`__PM_RUN__ build` writes static assets to `dist/`. Serve them with
`__PM_RUN__ preview` locally, or copy `dist/` to any static host.

Created with templatetree on __YEAR__.
