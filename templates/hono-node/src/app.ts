import { Hono } from "hono";
import { logger } from "hono/logger";
// @if drizzle
import { db } from "./db/index.ts";
import { notes } from "./db/schema.ts";
// @endif

export const app = new Hono();

app.use(logger());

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

// @if drizzle
app.get("/api/notes", async (c) => c.json(await db.select().from(notes).all()));
// @endif

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
});
