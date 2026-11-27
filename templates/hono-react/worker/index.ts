import { Hono } from "hono";
import { logger } from "hono/logger";
// @if drizzle
import { createDb, type D1 } from "./db/index.ts";
import { notes } from "./db/schema.ts";
// @endif

export interface Env {
  // Bindings and vars from wrangler.jsonc. Generate typed ones with `cf-typegen`.
  readonly APP_ENV?: string;
  // @if drizzle
  readonly DB: D1;
  // @endif
}

const api = new Hono<{ Bindings: Env }>();

api.use(logger());

api.get("/health", (c) =>
  c.json({
    status: "ok",
    runtime: "cloudflare-workers",
    env: c.env?.APP_ENV ?? "development",
  }),
);

api.get("/hello", (c) =>
  c.json({
    message: "Hello from __PROJECT_TITLE__",
  }),
);

api.get("/hello/:name", (c) => c.json({ message: `Hello, ${c.req.param("name")}!` }));

// @if drizzle
api.get("/notes", async (c) => {
  const db = createDb(c.env.DB);
  return c.json(await db.select().from(notes).all());
});
// @endif

const app = new Hono<{ Bindings: Env }>();

// /api/* is routed to this Worker (see run_worker_first in wrangler.jsonc).
// Everything else is served from the built client with SPA fallback.
app.route("/api", api);

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
});

export default app;
