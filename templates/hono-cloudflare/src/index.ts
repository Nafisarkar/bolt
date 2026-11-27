// @if openapi
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
// @endif
// @if zod-validation
import { zValidator } from "@hono/zod-validator";
// @endif
import type { ErrorHandler } from "hono";
// @if-not openapi
import { Hono } from "hono";
// @endif
// @if cors
import { cors } from "hono/cors";
// @endif
import { HTTPException } from "hono/http-exception";
// @if zod-validation
// @if-not openapi
import { z } from "zod";
// @endif
// @endif
// @if drizzle
import { createDb, type D1 } from "./db/index.ts";
import { notes } from "./db/schema.ts";
// @endif

/**
 * Vars and bindings from `wrangler.jsonc`. `__PM_RUN__ cf-typegen` writes the
 * generated ones to `worker-configuration.d.ts`; list the ones this Worker reads
 * here so `c.env` is typed.
 */
export interface Env {
  /** Comma-separated CORS allow-list; empty or unset falls back to `*`. */
  readonly CORS_ORIGIN?: string;
  // @if drizzle
  readonly DB: D1;
  // @endif
}

// @if openapi
export const app = new OpenAPIHono<{ Bindings: Env }>();
// @endif
// @if-not openapi
export const app = new Hono<{ Bindings: Env }>();
// @endif

// @if cors
// CORS_ORIGIN accepts a comma-separated allow-list; trailing slashes are stripped
// so `https://app.example.com/` still matches the browser's `Origin` header.
const corsOrigins = (value: string | undefined): string | string[] => {
  const origins = (value ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter((origin) => origin.length > 0);
  return origins.length > 0 ? origins : "*";
};

app.use("/api/*", (c, next) => cors({ origin: corsOrigins(c.env?.CORS_ORIGIN) })(c, next));
// @endif
app.get("/", (c) =>
  c.json({
    name: "__PACKAGE_NAME__",
    message: "Hello from __PROJECT_TITLE__",
    runtime: "cloudflare-workers",
  }),
);

app.get("/health", (c) => c.json({ status: "ok" }));

app.get("/api/hello/:name", (c) => c.json({ message: `Hello, ${c.req.param("name")}!` }));

// @if zod-validation
const validateSchema = z.object({ message: z.string().min(1) });

app.post(
  "/api/validate",
  zValidator("json", validateSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: "Invalid body", issues: result.error.issues }, 400);
    }
  }),
  (c) => {
    const { message } = c.req.valid("json");
    return c.json({ valid: true, message });
  },
);
// @endif

// @if openapi
const itemsRoute = createRoute({
  method: "get",
  path: "/api/items",
  responses: {
    200: {
      content: {
        "application/json": { schema: z.array(z.object({ id: z.number(), name: z.string() })) },
      },
      description: "List items",
    },
  },
});

app.openapi(itemsRoute, (c) => c.json([{ id: 1, name: "First item" }], 200));

app.doc("/api/doc", {
  openapi: "3.1.0",
  info: { title: "__PROJECT_TITLE__ API", version: "1.0.0" },
});
// @endif

// @if drizzle
app.get("/api/notes", async (c) => {
  const db = createDb(c.env.DB);
  return c.json(await db.select().from(notes).all());
});
// @endif

app.notFound((c) => c.json({ error: "Not found" }, 404));

export const onError: ErrorHandler<{ Bindings: Env }> = (error, c) => {
  if (error instanceof HTTPException) {
    // @hono/zod-validator reports an unparsable body as a 400 HTTPException;
    // the response is plain text by default, so answer with JSON instead.
    if (error.status === 400 && /malformed json/i.test(error.message)) {
      return c.json({ error: "Invalid JSON body" }, 400);
    }
    return error.getResponse();
  }

  if (error instanceof SyntaxError) {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
};

app.onError(onError);

export default app;
