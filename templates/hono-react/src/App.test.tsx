// @if vitest
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App.tsx";

describe("App", () => {
  it("renders the heading and the primary action", () => {
    render(<App />);

    expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
    expect(screen.getByRole("link", { name: "Start building" })).toBeDefined();
  });
});
// @endif
