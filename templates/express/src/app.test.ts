// @if vitest
import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "./app.ts";

describe("app", () => {
  it("responds on /health", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ok" });
  });

  it("greets a parameter", async () => {
    const response = await request(app).get("/api/hello/ada");
    expect(response.body).toEqual({ message: "Hello, ada!" });
  });
});
// @endif
