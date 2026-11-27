// @if vitest
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App.tsx";

function mockFetch(body: unknown, ok = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve({ ok, json: () => Promise.resolve(body), status: ok ? 200 : 500 })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("renders the heading and the API greeting", async () => {
    mockFetch({ message: "Hello from the worker" });
    render(<App />);

    expect(screen.getByRole("heading", { name: /__PROJECT_TITLE__/ })).toBeDefined();
    await waitFor(() => expect(screen.getByText("Hello from the worker")).toBeDefined());
  });

  it("degrades gracefully when the API fails", async () => {
    mockFetch({}, false);
    render(<App />);

    await waitFor(() => expect(screen.getByText("API unavailable")).toBeDefined());
  });
});
// @endif
