"use client";

import { useEffect, useState } from "react";

// The current time, refreshed every `everyMs`: for "in the last N minutes" checks that must stay pure in render.
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
