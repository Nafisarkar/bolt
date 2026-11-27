// @if vitest
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App.tsx";

describe("App", () => {
  it("renders the heading", () => {
    render(<App />);
    // Deliberately not matching on the project title: long directory names would
    // push the assertion past the 100 character line width.
    expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
    expect(screen.getByRole("link", { name: "Start building" })).toBeDefined();
  });
});
// @endif
