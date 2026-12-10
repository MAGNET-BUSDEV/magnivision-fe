import { describe, expect, it } from "vitest";
import { applyTheme, readTheme, THEME_KEY } from "./theme";

describe("theme", () => {
  it("applies and remembers the theme", () => {
    applyTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(readTheme()).toBe("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    applyTheme("light");
    expect(readTheme()).toBe("light");
  });
});
