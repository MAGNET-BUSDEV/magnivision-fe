import { describe, it, expect } from "vitest";
import { MAX_USE_CASES_PER_CAMERA, useCaseLimit } from "./limits";

describe("useCaseLimit", () => {
  it("caps the site setting at 4 and never goes below 1", () => {
    expect(MAX_USE_CASES_PER_CAMERA).toBe(4);
    expect(useCaseLimit(16)).toBe(4);
    expect(useCaseLimit(2)).toBe(2);
    expect(useCaseLimit(0)).toBe(1);
    expect(useCaseLimit(undefined)).toBe(4);
    expect(useCaseLimit(null)).toBe(4);
  });
});
