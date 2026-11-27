// @if openapi
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
// @endif
// @if zod-validation
import { zValidator } from "@hono/zod-validator";
// @endif
// @if-not openapi
import { Hono } from "hono";
// @endif
// @if cors
import { cors } from "hono/cors";
// @endif
// @if zod-validation
// @if-not openapi
import { z } from "zod";
// @endif
// @endif
// @if drizzle
import { createDb, type D1 } from "./db/index.ts";
import { notes } from "./db/schema.ts";
// @endif

// @if openapi
// @if drizzle
export const app = new OpenAPIHono<{ Bindings: { DB: D1 } }>();
// @endif
// @if-not drizzle
export const app = new OpenAPIHono();
// @endif
// @endif
// @if-not openapi
// @if drizzle
export const app = new Hono<{ Bindings: { DB: D1 } }>();
// @endif
// @if-not drizzle
export const app = new Hono();
// @endif
// @endif

// @if cors
app.use("/api/*", cors());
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

app.post("/api/validate", zValidator("json", validateSchema), (c) => {
  const { message } = c.req.valid("json");
  return c.json({ valid: true, message });
});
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

export default app;
