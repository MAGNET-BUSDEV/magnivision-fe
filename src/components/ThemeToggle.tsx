"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { applyTheme, readTheme, type Theme } from "@/lib/theme";

function subscribe(onChange: () => void) {
  const obs = new MutationObserver(onChange);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

/** Switches between the light and dark theme. The choice is kept in this browser. */
export function ThemeToggle({ className = "grid" }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => "light");
  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = next === "dark" ? "Switch to dark mode" : "Switch to light mode";
  return (
    <button type="button" aria-label={label} title={label} onClick={() => applyTheme(next)} className={`size-11 shrink-0 cursor-pointer place-items-center rounded-[14px] text-ink ${className}`}>
      {theme === "dark" ? <Sun aria-hidden className="size-5" strokeWidth={1.8} /> : <Moon aria-hidden className="size-5" strokeWidth={1.8} />}
    </button>
  );
}

/** The same switch as a menu row, for the account menu on phones where the top bar has no room. */
export function ThemeMenuItem({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => "light");
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      role="menuitem"
      type="button"
      onClick={() => applyTheme(next)}
      className={`flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left text-sm font-bold text-ink hover:bg-violet-50 ${className}`}
    >
      {theme === "dark" ? <Sun aria-hidden className="size-4 text-muted" /> : <Moon aria-hidden className="size-4 text-muted" />}
      {theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
  );
}
