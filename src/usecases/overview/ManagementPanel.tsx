"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useSystemLogAudit } from "@/api/generated/system-log/system-log";
import type { CameraViewDto } from "@/api/generated/magniVisionAPI.schemas";
import type { CameraStatus } from "@/contract/web";
import { Card } from "@/components/ui";
import { fmtLocalTime } from "@/lib/time";
import { cameraConfigState, configErrors, readUseCaseStatus } from "@/lib/camera-usecases";

// MANAGER and up: configuration state of the cameras and today's changes. Only rendered for those roles, so
// the audit request (MANAGER minimum) is never sent for a USER.
export function ManagementPanel({
  cameras,
  liveStatus,
  day,
  isToday,
}: {
  cameras: CameraViewDto[];
  liveStatus: Record<string, CameraStatus | null>;
  day: { from: string; to: string };
  isToday: boolean;
}) {
  const auditQuery = useSystemLogAudit({ ...day, limit: 5 });
  const audit = auditQuery.data?.rows ?? [];

  // Saved → applied: the engine reports the version it runs (appliedVersion) and any rejection (configError).
  const enabled = cameras.filter((c) => c.enabled);
  const reporting = enabled.filter((c) => liveStatus[c.id]);
  const rejected = reporting.filter((c) => cameraConfigState(c, liveStatus[c.id]) === "rejected");
  const pending = reporting.filter((c) => cameraConfigState(c, liveStatus[c.id]) === "waiting");
  const applied = reporting.length - rejected.length - pending.length;
  const unknown = enabled.length - reporting.length;
  const total = Math.max(enabled.length, 1);

  const segments = [
    { n: applied, label: "applied", cls: "bg-good" },
    { n: pending.length, label: "waiting for engine", cls: "bg-s4" },
    { n: rejected.length, label: "rejected", cls: "bg-crit" },
    { n: unknown, label: "not reporting", cls: "bg-surface-3" },
  ].filter((s) => s.n > 0);

  const problems = [
    ...rejected.map((c) => ({ cam: c, tag: "Rejected by engine", cls: "bg-crit-bg text-crit-ink", note: configErrors(liveStatus[c.id]).map(([uc, e]) => `${uc}: ${e}`).join(" · ") })),
    ...pending.map((c) => ({
      cam: c,
      tag: "Waiting for engine",
      cls: "bg-info-bg text-info",
      note: c.useCases
        .filter((u) => u.enabled && readUseCaseStatus(liveStatus[c.id], u.useCase)?.appliedVersion !== u.activeVersion)
        .map((u) => `${u.useCase}: saved v${u.activeVersion}, engine runs v${readUseCaseStatus(liveStatus[c.id], u.useCase)?.appliedVersion ?? "—"}`)
        .join(" · "),
    })),
  ];

  return (
    <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
      <Card
        title="Camera configuration"
        subtitle={isToday ? "Saved → applied, from engine reports" : "Current status (not tied to the date)"}
        actions={
          <Link href="/config/cameras" className="inline-flex items-center gap-1 text-[13px] font-bold text-forest hover:underline">
            All cameras <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        }
      >
        <div aria-hidden className="mb-2.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
          {segments.map((s) => (
            <span key={s.label} className={s.cls} style={{ flex: s.n / total }} />
          ))}
        </div>
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-ink-2">
          {segments.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1.5">
              <span className={`size-2 rounded-[3px] ${s.cls}`} />
              {s.n} {s.label}
            </span>
          ))}
        </div>
        {problems.length === 0 ? (
          <p className="text-sm text-muted">Every reporting camera runs the latest configuration.</p>
        ) : (
          <div className="-mx-5 sm:-mx-[18px]">
            {problems.map((p) => (
              <div key={p.cam.id} className="flex flex-wrap items-center gap-3 border-t border-line-soft px-5 py-3 sm:px-[18px]">
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${p.cls}`}>{p.tag}</span>
                <span className="flex min-w-[200px] flex-1 flex-col">
                  <span className="text-sm font-bold">{p.cam.name}</span>
                  <span className="text-xs text-muted">{p.note}</span>
                </span>
                <Link
                  href={`/config/cameras/${encodeURIComponent(p.cam.id)}/zones`}
                  className="inline-flex h-[34px] items-center rounded-[9px] bg-forest px-3 text-[13px] font-bold text-white hover:bg-accent-hover"
                >
                  Open zones
                </Link>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Latest changes"
        actions={
          <Link href="/system-log/audit" className="text-[13px] font-bold text-forest hover:underline">
            Log
          </Link>
        }
      >
        {auditQuery.isLoading ? (
          <p className="text-sm text-muted">Loading audit log…</p>
        ) : auditQuery.isError ? (
          <p className="text-sm text-muted">Couldn&apos;t load the audit log.</p>
        ) : audit.length === 0 ? (
          <p className="text-sm text-muted">No changes on this date.</p>
        ) : (
          <ul className="-mx-5 sm:-mx-[18px]">
            {audit.map((r) => (
              <li key={r.id} className="flex items-baseline gap-3 border-t border-line-soft px-5 py-2.5 text-[13px] sm:px-[18px]">
                <span className="w-11 shrink-0 font-mono text-xs text-muted">{fmtLocalTime(r.time).slice(0, 5)}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-bold">{r.actorName}</span>{" "}
                  <span className="text-ink-2">
                    {r.action} · {r.entity}
                    {r.entityId ? ` ${r.entityId}` : ""}
                  </span>
                </span>
                {r.auditCamera && (
                  <span className="shrink-0 rounded-full bg-warn-bg px-2 py-0.5 text-[10px] font-extrabold text-gold-ink">Audit camera</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
