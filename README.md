# bolt

A personal scaffolding CLI. `bolt` drops a ready-to-run React, Hono or Express
app into a folder, with the add-ons you actually use.

Templates are plain files in this repo — no remote fetches, no generators to
fight. Edit a template, it applies to the next scaffold.

```bash
bolt my-app            # interactive
bolt my-api -t express # straight to a template
bolt list              # what is available
```

## Install

Link the repo locally (builds `dist/` and adds `bolt` plus the `tt` alias to your
PATH):

```bash
bun install
bun link
bolt my-app
```

Install globally from GitHub (`dist/` is committed, so this works even when Bun
blocks the `prepare` script):

```bash
bun add -g github:Nafisarkar/bolt
bolt my-app
```

Run it without installing anything:

```bash
bunx github:Nafisarkar/bolt my-app
```

Or build a standalone executable:

```bash
bun run build:bin        # dist/bolt.exe (Windows) or dist/bolt
./dist/bolt list         # macOS / Linux
dist\bolt.exe list       # Windows
```

The binary looks for `templates/` next to itself and one level up; set
`BOLT_TEMPLATES=/path/to/templates` to point anywhere else.

The interactive flow asks for: project name → template → add-ons → port →
package manager → install dependencies → git init → open editor.
Every question can be answered ahead of time with a flag.

## Templates

| id | Stack | What you get |
| --- | --- | --- |
| `react-vite` | React 19 · Vite 8 · TypeScript | SPA, strict tsconfig, counter demo |
| `react-router` | React 19 · React Router 7 · Vite 8 | Nested routes, shared layout, `NavLink` nav, 404 |
| `react-tanstack` | React 19 · TanStack Router 1 · Vite 8 | Type-safe code-based routes, layout with `<Outlet />`, 404 |
| `hono` | Hono 4 · `@hono/node-server` | API routes split from bootstrap, logger, JSON 404/500 |
| `hono-cloudflare` | Hono 4 · Wrangler 4 | Worker entry, `wrangler.jsonc`, deploy script |
| `hono-react` | Hono 4 · React 19 · Workers | One Worker: Hono at `/api/*`, React SPA from assets |
| `express` | Express 5 · TypeScript | App split from listener, JSON body parsing, error handler |

Generated apps use Bun for scripts (`bun --watch`, `bun run build`) and
`bun install` by default, but `--pm` switches the install step to npm, pnpm or
yarn.

## Add-ons (feature packs)

Selected per project; only the applicable ones are offered.

| id | What it adds | Available for |
| --- | --- | --- |
| `biome` | One tool for lint + format: `biome.json`, `check` / `check:fix` / `lint` / `format` scripts | all |
| `vitest` | `test` + `test:watch`, jsdom + Testing Library (React) or supertest (Express), one example test | all |
| `tailwind` | Tailwind v4 through `@tailwindcss/vite`, wired into `vite.config.ts` and `index.css` | React |
| `drizzle` | Drizzle ORM schema + typed client, drizzle-kit scripts; SQLite for Node servers, D1 for Workers | Hono, Express, Hono+Cloudflare, Hono+React |
| `tanstack-query` | QueryClient provider, shared client config, devtools | React |
| `shadcn` | `cn()` helper, Button component, neutral theme tokens, `components.json`; requires Tailwind | React |
| `zustand` | Typed global store (`src/store/counter.ts`) | React |
| `jotai` | Atomic state example (`src/store/atoms.ts`) | React |
| `tanstack-table` | Sortable headless table example (TanStack Table 8) | React |
| `motion` | `motion/react` animated card | React |
| `better-auth` | Email/password auth on SQLite, mounted at `/api/auth/*` | Hono, Express |
| `zod-validation` | Zod-validated `POST /api/validate` | Hono, Express, Workers, Hono+React |
| `openapi` | `@hono/zod-openapi` routes and `/api/doc` spec | Hono, Workers, Hono+React |
| `rate-limit` | 60 requests/minute per client (Node servers) | Hono, Express |
| `cors` | CORS middleware for the API | Hono, Express, Workers, Hono+React |

Every template enables `biome` by default, and React templates (`react-vite`,
`react-router`, `react-tanstack`, `hono-react`) also enable Tailwind v4. Every
other pack is opt-in — pick them in the prompt or with `-f`. `bolt my-app` and
`bolt my-app -y` both include them; deselect in the picker, or pass `-f none` /
an explicit list.

`drizzle` adapts to the runtime: `better-sqlite3` on Node servers and D1 on
Workers (binding, `wrangler d1` migration scripts and a `drizzle.config.ts` for
`drizzle-kit generate/push/studio`).

## CLI reference

```
bolt [directory] [options]
bolt list
```

| Flag | Description |
| --- | --- |
| `-t, --template <id>` | Template id |
| `-f, --features <ids>` | Comma separated add-ons, `none` for an empty set |
| `--port <number>` | Port written into the project (`__PORT__`) |
| `-p, --pm <name>` | `bun` (default), `npm`, `pnpm`, `yarn` |
| `--install` / `--no-install` | Install dependencies (default: ask, or with `-y`: install) |
| `--git` / `--no-git` | `git init` + first commit |
| `--open` / `--no-open` | Open in `$EDITOR` / VS Code |
| `-y, --yes` | No prompts, use defaults |
| `--force` | Write into a non-empty directory |
| `-l, --list` | List templates and their add-ons |
| `-h, --help`, `-v, --version` | Help and version |

Examples:

```bash
bolt web -t react-vite -f tailwind,vitest -y
bolt api --template hono --features biome,drizzle --no-install
bolt edge -t hono-cloudflare -f vitest --port 8787
bolt admin -t react-router -f tailwind,vitest
bolt tsr -t react-tanstack -f tailwind,vitest
bolt api2 -t express -f drizzle,vitest
```

## Repository layout

```
src/
  index.ts      CLI entry: prompts, orchestration, next steps
  args.ts       dependency-free flag parser
  registry.ts   loads templates + feature packs (with variant resolution)
  render.ts     @if directives, __TOKEN__ replacement, dotfile renaming
  scaffold.ts   copies trees, merges package.json, writes add-on files
  post.ts       install / git / editor helpers
  naming.ts     package-name + title helpers
  types.ts      shared types
templates/
  react-vite/           template.json + project files
  react-router/
  react-tanstack/
  hono-node/
  hono-cloudflare/
  hono-react/
  express/
  _shared/features/     one folder per add-on:
                        better-auth, biome, cors, drizzle, jotai, motion,
                        openapi, rate-limit, shadcn, tailwind, tanstack-query,
                        tanstack-table, vitest, zod-validation, zustand
test/                   bun test suites
scripts/e2e.ts          end-to-end matrix: scaffold, install, check, test, build, smoke
scripts/check-readme.ts structural checks for generated READMEs (fences, headings, tables)
```

## How templates work

A template is a directory with a `template.json` plus the files to copy.
Everything is copied recursively except `template.json` and `features/`.

### `template.json`

```json
{
  "id": "react-vite",
  "label": "React + Vite",
  "description": "Single page app with React 19, Vite 8 and TypeScript",
  "stack": "react",
  "tags": ["react", "vite", "spa"],
  "port": 5173,
  "run": "dev",
  "defaultFeatures": ["biome", "tailwind"]
}
```

`stack` is one of `react`, `hono`, `express`, `cloudflare`. It selects feature
variants and is exposed to templates as `stack:<name>`.

### Dotfiles

Git and npm refuse to track files like `.gitignore` in a template, so a leading
underscore is turned into a dot on copy:

| Template file | Generated file |
| --- | --- |
| `_gitignore` | `.gitignore` |
| `_env.example` | `.env.example` |
| `biome.json.template` | `biome.json` |

A double underscore is an escape hatch — `__root.tsx` stays `__root.tsx` — and a
`.template` suffix is dropped on copy, which keeps tool config files from being
picked up by this repo's own tooling.

### Conditional content

Any line that is only a directive (optionally wrapped in `//`, `#`, `--`,
`/* */` or `<!-- -->`) is processed and removed:

```
// @if tailwind
import tailwindcss from "@tailwindcss/vite";
// @endif

/* @if stack:react */
browser styles
/* @else */
node styles
/* @endif */
```

Conditions are comma-separated ORs. Supported terms: `feature-id`,
`stack:<name>`, `pm:<name>`, `template:<id>`, plus `!term` negation.
Directives work in JSON files too — they are stripped before the file is
written, so the output stays valid JSON.

### Tokens

| Token | Value |
| --- | --- |
| `__PACKAGE_NAME__` | directory name, normalized to a valid package name |
| `__PROJECT_TITLE__` | `my-cool-app` → `My Cool App` |
| `__PROJECT_DESCRIPTION__` | the template description |
| `__PORT__` | port (flag, prompt, or template default) |
| `__PM__`, `__PM_RUN__` | `bun`, `bun run` |
| `__TEMPLATE_ID__`, `__YEAR__` | template id, current year |

Only known tokens are replaced; binary files are copied untouched.

### Feature packs

Shared packs live in `templates/_shared/features/<id>/`, template-specific
overrides in `templates/<template>/features/<id>/` (same id wins).

```json
{
  "id": "vitest",
  "label": "Vitest",
  "hint": "unit tests for the stack",
  "appliesTo": ["react", "hono", "express"],
  "devDeps": { "vitest": "^5.1.2" },
  "scripts": { "test": "vitest run", "test:watch": "vitest" },
  "variants": {
    "react": { "devDeps": { "jsdom": "^31.0.1" } },
    "express": { "devDeps": { "supertest": "^7.3.2" } }
  }
}
```

- `deps` / `devDeps` / `scripts` are merged into the generated `package.json`;
  script values get token replacement too (`__PACKAGE_NAME__` in a D1 script).
- `appliesTo` limits a pack to template stacks, `onlyFor` to template ids.
- `requires` pulls in another pack (for example `shadcn` requires `tailwind`).
- Files next to `feature.json` are copied after the template files.
- `variants/<name>/` files are copied only for matching templates. Precedence is
  template id → stack → `node`, so `variants/hono-react` beats `variants/node`.
  Variant deps/scripts merge in the same order, most specific last.

## Adding a template

1. `mkdir templates/my-thing` and add `template.json` with a unique `id`.
2. Drop in the files, using `_gitignore`, `__TOKEN__`s and `@if` blocks as needed.
3. Add feature packs under `features/` only if the shared ones do not fit.
4. `bolt list` should show it; scaffold with `bolt .playground/my-thing -t my-thing -f <packs>`.
5. Verify with `bun run e2e --only <id>` (scaffolds, installs, runs Biome, tsc, Vitest, builds and smoke-tests it).

## Development

```bash
bun run dev        # run the CLI from source
bun test ./test    # unit tests
bun run typecheck  # tsc --noEmit
bun run check      # Biome lint + format for src/, test/ and scripts/
bun run build      # dist/index.js
bun run build:bin  # standalone executable at dist/bolt(.exe)
bun run e2e        # full matrix: 7 templates x {defaults, all add-ons} + CLI/tooling checks
```
