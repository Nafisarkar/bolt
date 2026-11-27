import express from "express";
import type { NextFunction, Request, Response } from "express";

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

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
});
