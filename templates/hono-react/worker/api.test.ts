// @if vitest
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import app, { type Env, onError } from "./index.ts";

describe("worker api", () => {
  it("responds on /api/health with bindings", async () => {
    const response = await app.request("/api/health", undefined, { APP_ENV: "test" });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "ok", env: "test" });
  });

  it("greets a parameter", async () => {
    const response = await app.request("/api/hello/ada");
    await expect(response.json()).resolves.toEqual({ message: "Hello, ada!" });
  });

  it("returns JSON 404 for unknown api routes", async () => {
    const response = await app.request("/api/nope");
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Not found" });
  });

  it("returns JSON 404 for /api itself", async () => {
    const response = await app.request("/api");
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({ error: "Not found" });
  });

  it("returns a JSON 500 for unhandled errors", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const probe = new Hono<{ Bindings: Env }>();
    probe.get("/api/boom", () => {
      throw new Error("probe");
    });
    probe.onError(onError);

    const response = await probe.request("/api/boom");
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
