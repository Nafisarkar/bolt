// @if openapi
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
// @endif
// @if zod-validation
import { zValidator } from "@hono/zod-validator";
// @endif
import { Hono } from "hono";
// @if cors
import { cors } from "hono/cors";
// @endif
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
// @if zod-validation
// @if-not openapi
import { z } from "zod";
// @endif
// @endif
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

// @if openapi
const api = new OpenAPIHono<{ Bindings: Env }>();
// @endif
// @if-not openapi
const api = new Hono<{ Bindings: Env }>();
// @endif

api.use(logger());

// @if cors
api.use("*", cors());
// @endif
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

// @if zod-validation
const validateSchema = z.object({ message: z.string().min(1) });

api.post("/validate", zValidator("json", validateSchema), (c) => {
  const { message } = c.req.valid("json");
  return c.json({ valid: true, message });
});
// @endif

// @if openapi
const itemsRoute = createRoute({
  method: "get",
  path: "/items",
  responses: {
    200: {
      content: {
        "application/json": { schema: z.array(z.object({ id: z.number(), name: z.string() })) },
      },
      description: "List items",
    },
  },
});

api.openapi(itemsRoute, (c) => c.json([{ id: 1, name: "First item" }], 200));

api.doc("/doc", {
  openapi: "3.1.0",
  info: { title: "__PROJECT_TITLE__ API", version: "1.0.0" },
  servers: [{ url: "/api" }],
});
// @endif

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
  if (error instanceof SyntaxError || (error instanceof HTTPException && error.status === 400)) {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
});

export default app;
