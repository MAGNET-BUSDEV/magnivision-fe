"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, RefreshCw, Video } from "lucide-react";
import { useBookmarksList } from "@/api/generated/bookmarks/bookmarks";
import type { BookmarkRowDto } from "@/api/generated/magniVisionAPI.schemas";
import { GLASS_SURFACE, PageHeader, SeverityBadge } from "@/components/ui";
import { EvidenceButton } from "@/components/EvidenceButton";
import { fmtLocalTime, siteZoneLabel } from "@/lib/time";
import { describeEvent } from "@/usecases/overview/activity";
import { BookmarkButton } from "./BookmarkButton";

const PAGE = 50;

const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** My bookmarks: the events this user saved, newest bookmark first. Private to the account. */
export function BookmarksPage() {
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [earlier, setEarlier] = useState<BookmarkRowDto[]>([]);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const q = useBookmarksList({ limit: PAGE, ...(cursor ? { cursor } : {}) });
  const rows = [...earlier, ...(q.data?.rows ?? [])].filter((r) => !removed.has(r.event.id));

  function loadMore() {
    if (!q.data?.nextCursor) return;
    setEarlier((prev) => [...prev, ...(q.data?.rows ?? [])]);
    setCursor(q.data.nextCursor);
  }

  return (
    <>
      <PageHeader title="My bookmarks" subtitle="Events you saved to come back to. Only you can see your bookmarks." />
      <section aria-label="Bookmarked events" className={`${GLASS_SURFACE} flex min-w-0 flex-col gap-2 rounded-3xl p-[18px] sm:p-[22px]`}>
        {q.isLoading ? (
          <p className="py-10 text-center text-sm text-muted">Loading bookmarks…</p>
        ) : q.isError ? (
          <p className="py-10 text-center text-sm text-muted">Bookmarks could not be loaded. Check the connection and refresh the page.</p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <Bookmark aria-hidden className="size-7 text-muted" />
            <p className="text-[15px] font-extrabold text-ink">No bookmarks yet</p>
            <p className="max-w-sm text-sm text-muted">Tap the bookmark next to any activity on Overview or Events to keep it here.</p>
            <Link href="/" className="mt-1 text-sm font-extrabold text-accent hover:underline">
              Go to Overview
            </Link>
          </div>
        ) : (
          <ul className="flex flex-col">
            {rows.map((r) => {
              const e = r.event;
              const { title, detail } = describeEvent(e);
              const cam = e.cameraName ?? e.cameraId ?? "Camera";
              const hasEvidence = Boolean(e.snapshotUrl || e.clipUrl);
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-line-soft px-1 py-3 first:border-t-0">
                  <span className="flex w-[110px] shrink-0 flex-col">
                    <span className="font-mono text-sm text-ink">{fmtLocalTime(e.time).slice(0, 5)}</span>
                    <span className="text-xs text-muted">{dayLabel(e.time)}</span>
                  </span>
                  <span className="flex min-w-0 flex-1 basis-56 flex-col">
                    <span className="text-[15px] leading-snug font-extrabold text-ink">{title}</span>
                    <span className="truncate text-[13px] text-muted">
                      {cam}
                      {detail ? ` · ${detail}` : ""}
                    </span>
                    {r.note && <span className="mt-0.5 text-[13px] text-ink-2">“{r.note}”</span>}
                  </span>
                  <SeverityBadge severity={e.severity} />
                  <span className="flex items-center gap-1">
                    {hasEvidence && (
                      <EvidenceButton snapshotUrl={e.snapshotUrl} clipUrl={e.clipUrl} eventId={e.id} evidence={e.evidence} title={`${cam} · ${fmtLocalTime(e.time)} ${siteZoneLabel()}`} variant="icon" />
                    )}
                    {e.cameraId && (
                      <Link href={`/live?cam=${encodeURIComponent(e.cameraId)}`} aria-label={`Open ${cam} live`} title="Open camera" className="grid size-9 place-items-center rounded-[10px] text-muted hover:bg-violet-50 hover:text-ink">
                        <Video aria-hidden className="size-[18px]" />
                      </Link>
                    )}
                    <BookmarkButton eventId={e.id} bookmarked onChange={(on) => !on && setRemoved((s) => new Set(s).add(e.id))} />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {q.data?.nextCursor && (
          <button type="button" onClick={loadMore} disabled={q.isFetching} className="mt-1 inline-flex cursor-pointer items-center gap-1.5 self-center text-sm font-extrabold text-accent hover:underline disabled:opacity-50">
            <RefreshCw aria-hidden className={`size-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
            {q.isFetching ? "Loading…" : "Show older bookmarks"}
          </button>
        )}
      </section>
    </>
  );
}
