// @if better-auth
import { toNodeHandler } from "better-auth/node";
// @endif
// @if cors
import cors from "cors";
// @endif
import type { NextFunction, Request, Response } from "express";
import express from "express";
// @if rate-limit
import { rateLimit } from "express-rate-limit";
// @endif
// @if zod-validation
import { z } from "zod";
// @endif
// @if better-auth
import { auth } from "./auth.ts";
// @endif
// @if drizzle
import { db } from "./db/index.ts";
import { notes } from "./db/schema.ts";
// @endif

export const app = express();

// @if better-auth
// Must be mounted before express.json(), which would consume the raw body.
app.all("/api/auth/*splat", toNodeHandler(auth));
// @endif

app.use(express.json());

// @if cors
app.use(cors({ origin: process.env.CORS_ORIGIN ?? true }));
// @endif
// @if rate-limit
app.use(
  "/api",
  rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false }),
);
// @endif

app.get("/", (_req, res) => {
  res.json({
    name: "__PACKAGE_NAME__",
    message: "Hello from __PROJECT_TITLE__",
  });
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

app.get("/api/hello/:name", (req, res) => {
  res.json({ message: `Hello, ${req.params.name}!` });
});

// @if zod-validation
const validateSchema = z.object({ message: z.string().min(1) });

app.post("/api/validate", (req, res) => {
  const parsed = validateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body", issues: parsed.error.issues });
    return;
  }

  res.json({ valid: true, message: parsed.data.message });
});
// @endif

// @if drizzle
app.get("/api/notes", async (_req, res) => {
  res.json(await db.select().from(notes).all());
});
// @endif

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status =
    typeof error === "object" && error !== null
      ? ((error as { status?: unknown; statusCode?: unknown }).status ??
        (error as { statusCode?: unknown }).statusCode)
      : undefined;

  if (typeof status === "number" && status >= 400 && status < 500) {
    res.status(status).json({ error: "Invalid request" });
    return;
  }

  console.error(error);
  res.status(500).json({ error: "Internal server error" });
});
