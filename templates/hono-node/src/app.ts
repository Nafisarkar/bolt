// @if rate-limit
import { getConnInfo } from "@hono/node-server/conninfo";
// @endif
// @if openapi
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
// @endif
// @if zod-validation
import { zValidator } from "@hono/zod-validator";
// @endif
// @if-not openapi
import { Hono } from "hono";
// @endif
import { bodyLimit } from "hono/body-limit";
// @if cors
import { cors } from "hono/cors";
// @endif
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
// @if rate-limit
import { rateLimiter } from "hono-rate-limiter";
// @endif
// @if zod-validation
// @if-not openapi
import { z } from "zod";
// @endif
// @endif
// @if better-auth
import { auth } from "./auth.ts";
// @endif
// @if drizzle
import { db } from "./db/index.ts";
import { notes } from "./db/schema.ts";
// @endif

// @if openapi
export const app = new OpenAPIHono();
// @endif
// @if-not openapi
export const app = new Hono();
// @endif

// @if cors
// CORS_ORIGIN accepts a comma-separated list; trailing slashes are stripped so
// `http://localhost:5173/` still matches the browser's Origin header.
const corsOrigins = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter((origin) => origin.length > 0);

// Registered before bodyLimit so that 413 responses also carry CORS headers.
app.use("/api/*", cors({ origin: corsOrigins.length > 0 ? corsOrigins : "*" }));

// @endif
app.use(
  bodyLimit({
    maxSize: 100 * 1024,
    onError: (c) => c.json({ error: "Request body too large" }, 413),
  }),
);
app.use(logger());

// @if rate-limit
app.use(
  "/api/*",
  rateLimiter({
    windowMs: 60_000,
    limit: 60,
    standardHeaders: "draft-7",
    keyGenerator: (c) => {
      try {
        return getConnInfo(c).remote.address ?? "anonymous";
      } catch {
        return "anonymous";
      }
    },
    handler: (c) => c.json({ error: "Too many requests" }, 429),
  }),
);
// @endif

app.get("/", (c) =>
  c.json({
    name: "__PACKAGE_NAME__",
    message: "Hello from __PROJECT_TITLE__",
  }),
);

app.get("/health", (c) =>
  c.json({
    status: "ok",
    uptime: process.uptime(),
  }),
);

app.get("/api/hello/:name", (c) => c.json({ message: `Hello, ${c.req.param("name")}!` }));

// @if better-auth
app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));
// @endif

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
app.get("/api/notes", async (c) => c.json(await db.select().from(notes).all()));
// @endif

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  if (error instanceof HTTPException) {
    if (error.status === 400 && /malformed json/i.test(error.message)) {
      return c.json({ error: "Invalid JSON body" }, 400);
    }

    // Keep the exception's own status, body and headers (401, 403, 404, 422, ...).
    return error.getResponse();
  }

  if (error instanceof SyntaxError) {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
});
