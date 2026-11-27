import { Hono } from "hono";
import { logger } from "hono/logger";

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

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
});
