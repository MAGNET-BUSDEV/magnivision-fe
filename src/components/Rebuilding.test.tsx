import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Rebuilding } from "./Rebuilding";

describe("Rebuilding", () => {
  it("renders the title and rebuilding notice with task code", () => {
    render(<Rebuilding title="Vehicle gate" task="T5" />);

    expect(screen.getByRole("heading", { name: "Vehicle gate" })).toBeDefined();
    expect(
      screen.getByText("This page is moving to the new API (T5).")
    ).toBeDefined();
  });
});
