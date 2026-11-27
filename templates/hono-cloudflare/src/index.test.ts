// @if vitest
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { app, type Env, onError } from "./index.ts";

describe("worker", () => {
  it("responds on /health", async () => {
    const response = await app.request("/health");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "ok" });
  });

  it("greets a parameter", async () => {
    const response = await app.request("/api/hello/ada");
    await expect(response.json()).resolves.toEqual({ message: "Hello, ada!" });
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const response = await app.request("/nope");
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({ error: "Not found" });
  });

  it("returns a JSON 500 for unhandled errors", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const probe = new Hono<{ Bindings: Env }>();
    probe.get("/boom", () => {
      throw new Error("probe");
    });
    probe.onError(onError);

    const response = await probe.request("/boom");
    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({ error: "Internal server error" });

    logged.mockRestore();
  });
  // @if zod-validation

  it("returns Zod issues for an invalid body", async () => {
    const response = await app.request("/api/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "" }),
    });

    expect(response.status).toBe(400);
    const payload = (await response.json()) as { error: string; issues: unknown[] };
    expect(payload.error).toBe("Invalid body");
    expect(Array.isArray(payload.issues)).toBe(true);
    expect(payload.issues.length).toBeGreaterThan(0);
  });

  it("returns a JSON 400 for a malformed JSON body", async () => {
    const response = await app.request("/api/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });

    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({ error: "Invalid JSON body" });
  });
  // @endif
});
// @endif
