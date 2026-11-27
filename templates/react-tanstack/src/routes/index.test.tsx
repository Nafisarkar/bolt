// @if vitest
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./index.tsx";

describe("Home", () => {
  it("renders the heading", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: "Home" })).toBeDefined();
  });
});
// @endif
