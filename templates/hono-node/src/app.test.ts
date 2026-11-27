// @if vitest
import { describe, expect, it } from "vitest";
import { app } from "./app.ts";

describe("app", () => {
  it("responds on /health", async () => {
    const response = await app.request("/health");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "ok" });
  });

  it("greets a parameter", async () => {
    const response = await app.request("/api/hello/ada");
    await expect(response.json()).resolves.toEqual({ message: "Hello, ada!" });
  });
});
// @endif
