import type { NextFunction, Request, Response } from "express";
import express from "express";
// @if drizzle
import { db } from "./db/index.ts";
import { notes } from "./db/schema.ts";
// @endif

export const app = express();

app.use(express.json());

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

// @if drizzle
app.get("/api/notes", async (_req, res) => {
  res.json(await db.select().from(notes).all());
});
// @endif

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
});
