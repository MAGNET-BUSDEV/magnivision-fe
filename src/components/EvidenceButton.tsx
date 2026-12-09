"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleDot, Film, Info, OctagonAlert, Play, Save, X, type LucideIcon } from "lucide-react";
import { useEvidenceKeep } from "@/api/generated/evidence/evidence";
import { EvidenceStatus, type EventEvidenceDto } from "@/api/generated/magniVisionAPI.schemas";
import { ApiError } from "@/api/http";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { Badge, type Tone } from "@/components/ui";
import { isLiveDataKey } from "@/live";

const dialogCls =
  "m-auto w-[min(960px,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/70";
const closeBtn =
  "grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface text-forest hover:bg-violet-100";

// `chip` is the short word on the 64 px thumbnail; `label` is the full one in the dialog.
const EVIDENCE: Record<EventEvidenceDto["status"], { label: string; chip: string; tone: Tone; Icon: LucideIcon; chipCls: string }> = {
  [EvidenceStatus.KEPT]: { label: "Saved", chip: "Saved", tone: "good", Icon: CircleCheck, chipCls: "bg-good-bg text-good" },
  [EvidenceStatus.QUEUED]: { label: "Saving…", chip: "Saving", tone: "info", Icon: Info, chipCls: "bg-info-bg text-info" },
  [EvidenceStatus.FAILED]: { label: "Failed", chip: "Failed", tone: "crit", Icon: OctagonAlert, chipCls: "bg-crit-bg text-crit-ink" },
  [EvidenceStatus.NO_RECORDING]: { label: "No recording", chip: "None", tone: "off", Icon: CircleDot, chipCls: "bg-off-bg text-muted" },
};

// An event's evidence from its row's snapshotUrl and clipUrl. Both are /media URLs behind the session.
// A clip that fails to load (404 RECORDING_NOT_AVAILABLE, or the recording is gone) shows "Recording not available".
// With `eventId` and `evidence` it also shows the kept-clip status, and a MANAGER can keep the clip by hand.
export function EvidenceButton({
  snapshotUrl,
  clipUrl,
  title,
  eventId,
  evidence,
  variant = "thumb",
}: {
  snapshotUrl: string | null;
  clipUrl: string | null;
  title: string;
  eventId?: string;
  evidence?: EventEvidenceDto | null;
  /** thumb: small snapshot; feed: wide snapshot with a REC tag when there is a clip; clip: a "View clip" button; icon: a small play button. */
  variant?: "thumb" | "feed" | "clip" | "icon";
}) {
  const { me } = useMe();
  const queryClient = useQueryClient();
  // The answer of "Simpan bukti", shown at once; the row's own status wins again as soon as it changes.
  const [kept, setKept] = useState<{ from: string | null; value: EventEvidenceDto } | null>(null);
  const [keepError, setKeepError] = useState<string | null>(null);
  const keep = useEvidenceKeep({
    mutation: {
      onSuccess: (r) => {
        setKeepError(null);
        setKept({ from: evidence?.status ?? null, value: { status: r.status, reason: r.reason } });
        void queryClient.invalidateQueries({ predicate: (q) => isLiveDataKey(q.queryKey) });
      },
      onError: (err) => setKeepError(err instanceof ApiError && err.message ? err.message : "Could not save the evidence."),
    },
  });
  const shown = kept && kept.from === (evidence?.status ?? null) ? kept.value : (evidence ?? null);
  const status = shown ? EVIDENCE[shown.status] : null;
  const canKeep =
    !!eventId &&
    !!me &&
    roleAtLeast(me.role, "MANAGER") &&
    shown?.status !== EvidenceStatus.KEPT &&
    shown?.status !== EvidenceStatus.QUEUED;

  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [snapshotFailed, setSnapshotFailed] = useState(false);
  const [clipFailed, setClipFailed] = useState(false);
  if (!snapshotUrl && !clipUrl) return <span className="text-muted">—</span>;

  const openDialog = () => {
    setOpen(true);
    dialog.current?.showModal();
  };

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={openDialog}
          aria-label={`${clipUrl ? "View clip" : "View photo"} ${title}`}
          title={clipUrl ? "View clip" : "View photo"}
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-[10px] bg-ink/[0.05] text-ink-2 hover:bg-accent hover:text-white"
        >
          {clipUrl ? <Play aria-hidden className="size-4" /> : <Film aria-hidden className="size-4" />}
        </button>
      ) : variant === "clip" ? (
        <button
          type="button"
          onClick={openDialog}
          aria-label={`View clip ${title}`}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-ink/10 bg-white/75 px-3.5 text-[13.5px] font-extrabold whitespace-nowrap text-ink hover:bg-white"
        >
          <Film aria-hidden className="size-4" />
          {clipUrl ? "View clip" : "View photo"}
        </button>
      ) : variant === "feed" ? (
        <button
          type="button"
          onClick={openDialog}
          aria-label={`View event evidence ${title}`}
          className="relative block h-[58px] w-[104px] shrink-0 cursor-pointer overflow-hidden rounded-xl bg-[linear-gradient(160deg,#3a3550,#1b1a2e)] hover:ring-2 hover:ring-accent/50"
        >
          {snapshotUrl && !snapshotFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- a session-protected JPEG from the API, nothing to optimize
            <img src={snapshotUrl} alt="" loading="lazy" onError={() => setSnapshotFailed(true)} className="size-full object-cover" />
          ) : (
            <Film aria-hidden className="m-auto size-5 text-white/60" />
          )}
          {clipUrl && (
            <span className="absolute bottom-1 left-1 inline-flex items-center gap-1 rounded-full bg-ink/70 px-1.5 text-[10px] leading-4 font-extrabold text-white">
              <span aria-hidden className="size-1.5 rounded-full bg-[#F04438]" />
              REC
            </span>
          )}
        </button>
      ) : (
      <button
        type="button"
        onClick={openDialog}
        aria-label={`View event evidence ${title}`}
        className="group relative block h-10 w-16 cursor-pointer overflow-hidden rounded-lg border border-line bg-surface-2 hover:ring-2 hover:ring-lime"
      >
        {snapshotUrl && !snapshotFailed ? (
          // eslint-disable-next-line @next/next/no-img-element -- a session-protected JPEG from the API, nothing to optimize
          <img src={snapshotUrl} alt="" loading="lazy" onError={() => setSnapshotFailed(true)} className="size-full object-cover" />
        ) : (
          <Film aria-hidden className="m-auto size-4 text-forest" />
        )}
        {status && (
          <span
            title={`Evidence: ${status.label}`}
            className={`absolute left-0.5 top-0.5 inline-flex max-w-[calc(100%-4px)] items-center gap-0.5 rounded px-1 text-[10px] leading-4 font-bold ${status.chipCls}`}
          >
            <status.Icon aria-hidden className="size-2.5 shrink-0" />
            <span className="truncate">{status.chip}</span>
          </span>
        )}
        {clipUrl && (
          <span className="absolute right-0.5 bottom-0.5 grid size-4 place-items-center rounded-full bg-forest/90 text-lime">
            <Play aria-hidden className="size-2.5" />
          </span>
        )}
      </button>
      )}
      <dialog
        ref={dialog}
        onClose={() => {
          setOpen(false);
          setClipFailed(false);
          setKeepError(null);
        }}
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className={dialogCls}
      >
        {open && (
          <div className="grid gap-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-forest">{title}</h2>
                {status && <Badge tone={status.tone}>{`Evidence: ${status.label}`}</Badge>}
              </div>
              <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className={closeBtn}>
                <X aria-hidden className="size-4" />
              </button>
            </div>
            <div className={`grid gap-4 ${snapshotUrl && clipUrl ? "md:grid-cols-2" : ""}`}>
              {snapshotUrl && (
                <figure className="grid gap-1.5">
                  {snapshotFailed ? (
                    <div className="grid aspect-video place-items-center rounded-xl bg-surface-2 p-4 text-center text-xs font-bold text-ink-2">
                      Snapshot not available
                    </div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- a session-protected JPEG from the API
                    <img src={snapshotUrl} alt={`Snapshot ${title}`} className="w-full rounded-xl bg-black" />
                  )}
                  <figcaption className="text-xs font-semibold text-muted">Snapshot at the time of the event (AI annotations)</figcaption>
                </figure>
              )}
              {clipUrl && (
                <figure className="grid gap-1.5">
                  {clipFailed ? (
                    <div className="grid aspect-video place-items-center rounded-xl bg-surface-2 p-4 text-center text-xs font-bold text-ink-2">
                      Recording not available
                    </div>
                  ) : (
                    <video
                      src={clipUrl}
                      controls
                      autoPlay
                      muted
                      playsInline
                      onError={() => setClipFailed(true)}
                      className="w-full rounded-xl bg-black"
                    />
                  )}
                  <figcaption className="text-xs font-semibold text-muted">Recorded clip around the time of the event</figcaption>
                </figure>
              )}
            </div>
            {canKeep && (
              <div className="flex flex-wrap items-center justify-end gap-3">
                {keepError && <span className="text-xs font-bold text-crit-ink">{keepError}</span>}
                <button
                  type="button"
                  disabled={keep.isPending}
                  onClick={() => eventId && keep.mutate({ id: eventId })}
                  className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
                >
                  <Save aria-hidden className="size-4" />
                  {keep.isPending ? "Saving…" : "Save evidence"}
                </button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
