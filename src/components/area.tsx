"use client";

import Link from "next/link";
import { Video } from "lucide-react";
import type { ReactNode } from "react";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import type { CameraStatus } from "@/contract/web";
import { useStatus } from "@/live";
import { runsAnyOf } from "@/lib/camera-usecases";

// Area pages group their blocks by meaning (live state, today's totals, history); the mockup shows them without headings.
export function AreaSection({ title, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="mb-5">
      {children}
    </section>
  );
}

function statusText(s: CameraStatus | null | undefined) {
  if (!s) return { label: "Offline", dot: "bg-off", ink: "text-ink-2", warn: true };
  const fps = typeof s.fps === "number" ? ` · ${s.fps.toFixed(1)} fps` : "";
  if (s.state !== "RUNNING") return { label: `Paused${fps}`, dot: "bg-warn", ink: "text-gold-ink", warn: true };
  return { label: `Live${fps}`, dot: "bg-good", ink: "text-good-ink", warn: false };
}

// The area's cameras as cards (live state from the status stream). `detail` adds a use-case line per camera.
export function AreaNow({
  useCases,
  detail,
  stacked,
}: {
  useCases: string[];
  stacked?: boolean;
  detail?: (status: CameraStatus | null | undefined) => ReactNode;
}) {
  const camerasQuery = useCamerasList();
  const { cameras: liveStatus } = useStatus();
  const cams = (camerasQuery.data ?? []).filter((c) => c.enabled && runsAnyOf(c, useCases));

  if (camerasQuery.isLoading) return <p className="text-sm text-muted">Loading cameras…</p>;
  if (cams.length === 0) return <p className="text-sm text-muted">No active cameras in this area yet.</p>;

  return (
    <div className={stacked ? "grid grid-cols-2 gap-3" : "grid grid-cols-1 gap-3.5 sm:grid-cols-2"}>
      {cams.map((c) => {
        const s = liveStatus[c.id];
        const st = statusText(s);
        return (
          <Link
            key={c.id}
            href={`/live?cam=${encodeURIComponent(c.id)}`}
            className={`relative block aspect-[16/9] overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#34314f_0%,#1b1a2e_100%)] text-white transition-transform hover:-translate-y-0.5 ${
              !s ? "" : st.warn ? "shadow-[0_0_0_3px_#f5a524]" : ""
            }`}
          >
            <span
              aria-hidden
              className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.05)_0_1px,transparent_1px_44px),repeating-linear-gradient(0deg,rgba(255,255,255,0.05)_0_1px,transparent_1px_44px)]"
            />
            <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-[3px] text-[11px] font-extrabold">
              <span className={`size-1.5 rounded-full ${s ? (st.warn ? "bg-warn" : "bg-[#3dd68c]") : "bg-off"}`} />
              {st.label}
            </span>
            <span className="absolute inset-x-0 bottom-0 flex flex-col bg-[linear-gradient(180deg,transparent,rgba(0,0,0,0.6))] px-3 pt-[18px] pb-2.5">
              <span className="truncate text-[13px] font-extrabold">{c.name}</span>
              {detail && <span className="truncate text-xs text-[#d7dae0]">{detail(s)}</span>}
            </span>
            <Video aria-hidden className="absolute top-1/2 left-1/2 size-6 -translate-x-1/2 -translate-y-1/2 text-white/30" />
          </Link>
        );
      })}
    </div>
  );
}

export const AREA_TITLE = "Areas";
export const AREA_SUBTITLE = "One place for all four areas. Pick an area in the tabs.";
