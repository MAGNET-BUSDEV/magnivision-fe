"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { bookmarksRemove, bookmarksUpsert } from "@/api/generated/bookmarks/bookmarks";

/** Refresh every list that shows the bookmark flag: events, the overview feed and My bookmarks. */
export function useRefreshBookmarks() {
  const qc = useQueryClient();
  return () =>
    qc.invalidateQueries({
      predicate: (q) => {
        const k = String(q.queryKey[0] ?? "");
        return k.startsWith("/api/v1/events") || k.startsWith("/api/v1/bookmarks");
      },
    });
}

/**
 * Personal bookmark on one event (private to the signed-in user; separate from Keep clip).
 * Flips at once and rolls back if the server refuses.
 */
export function BookmarkButton({
  eventId,
  bookmarked,
  variant = "icon",
  onChange,
}: {
  eventId: string;
  bookmarked: boolean;
  variant?: "icon" | "button";
  onChange?: (on: boolean) => void;
}) {
  const [on, setOn] = useState(bookmarked);
  const [prop, setProp] = useState(bookmarked);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const refresh = useRefreshBookmarks();
  if (prop !== bookmarked) {
    setProp(bookmarked);
    setOn(bookmarked);
  }

  async function toggle(ev: React.MouseEvent) {
    ev.preventDefault();
    ev.stopPropagation();
    if (busy) return;
    const next = !on;
    setOn(next);
    setBusy(true);
    setFailed(false);
    try {
      if (next) await bookmarksUpsert(eventId, {});
      else await bookmarksRemove(eventId);
      onChange?.(next);
      void refresh();
    } catch {
      setOn(!next);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const label = failed ? "Bookmark not saved, try again" : on ? "Remove bookmark" : "Bookmark this event";
  if (variant === "button") {
    return (
      <button
        type="button"
        aria-pressed={on}
        title={label}
        onClick={toggle}
        disabled={busy}
        className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-sm font-extrabold disabled:opacity-60 ${
          on ? "border-violet-200 bg-violet-100 text-violet-800" : "border-line bg-white text-ink hover:bg-violet-50"
        }`}
      >
        <Bookmark aria-hidden className="size-[18px]" fill={on ? "currentColor" : "none"} />
        {on ? "Bookmarked" : "Bookmark"}
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={toggle}
      disabled={busy}
      className={`grid size-9 shrink-0 cursor-pointer place-items-center rounded-[10px] hover:bg-violet-50 disabled:opacity-60 ${
        on ? "text-accent" : failed ? "text-crit" : "text-muted hover:text-ink"
      }`}
    >
      <Bookmark aria-hidden className="size-[18px]" fill={on ? "currentColor" : "none"} />
    </button>
  );
}
