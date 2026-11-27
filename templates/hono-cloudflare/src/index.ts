import { Hono } from "hono";

// Add your Worker bindings here and pass them to Hono:
//   const app = new Hono<{ Bindings: { APP_ENV: string } }>();
export const app = new Hono();

app.get("/", (c) =>
  c.json({
    name: "__PACKAGE_NAME__",
    message: "Hello from __PROJECT_TITLE__",
    runtime: "cloudflare-workers",
  }),
);

app.get("/health", (c) => c.json({ status: "ok" }));

app.get("/api/hello/:name", (c) => c.json({ message: `Hello, ${c.req.param("name")}!` }));

app.notFound((c) => c.json({ error: "Not found" }, 404));

export default app;
