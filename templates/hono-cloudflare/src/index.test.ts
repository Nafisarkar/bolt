// @if vitest
import { describe, expect, it } from "vitest";
import { app } from "./index.ts";

describe("worker", () => {
  it("responds on /health", async () => {
    const response = await app.request("/health");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "ok" });
  });
});
// @endif
