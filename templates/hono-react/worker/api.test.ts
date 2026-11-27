// @if vitest
import { describe, expect, it } from "vitest";
import app from "./index.ts";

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
});
// @endif
