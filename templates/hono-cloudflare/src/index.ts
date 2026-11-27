import { Hono } from "hono";
// @if drizzle
import { createDb, type D1 } from "./db/index.ts";
import { notes } from "./db/schema.ts";
// @endif

// Add your Worker bindings here and pass them to Hono:
//   const app = new Hono<{ Bindings: { APP_ENV: string } }>();
// @if drizzle
export const app = new Hono<{ Bindings: { DB: D1 } }>();
// @endif
// @if-not drizzle
export const app = new Hono();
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

// @if drizzle
app.get("/api/notes", async (c) => {
  const db = createDb(c.env.DB);
  return c.json(await db.select().from(notes).all());
});
// @endif

app.notFound((c) => c.json({ error: "Not found" }, 404));

export default app;
