"use client";

import Link from "next/link";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { useStatus } from "@/live";
import { RequireRole } from "@/auth/RequireRole";
import { Badge, Card, PageHeader, Table, Tile, Tiles, type Tone } from "@/components/ui";
import { SetupTabs } from "@/components/client";
import { configErrors } from "@/lib/camera-usecases";
import { useNow } from "@/lib/useNow";
import type { CameraStatus } from "@/contract/web";

// AI setup › Health & streams: the engine's view of every camera, from the status room (no new API).
// Restart history, stream bitrate and per-camera uptime need the backend (see docs/BE-REQUESTS.md).

type Health = "online" | "reconnecting" | "offline";
const healthOf = (s: CameraStatus | null | undefined): Health =>
  !s ? "offline" : s.state?.toUpperCase() === "RUNNING" ? "online" : "reconnecting";
const HEALTH: Record<Health, { label: string; tone: Tone }> = {
  online: { label: "Online", tone: "good" },
  reconnecting: { label: "Reconnecting", tone: "warn" },
  offline: { label: "Offline", tone: "off" },
};

export function ago(ms: number | null | undefined, now: number): string {
  if (!ms) return "—";
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return `${s.toFixed(0)} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
}

export function CameraHealthPage() {
  const camerasQuery = useCamerasList();
  const { cameras: status, paused } = useStatus();
  const now = useNow(5_000);
  const cameras = camerasQuery.data ?? [];

  const counts = { online: 0, reconnecting: 0, offline: 0 } as Record<Health, number>;
  for (const c of cameras) counts[healthOf(status[c.id])]++;
  const rejected = cameras.filter((c) => configErrors(status[c.id]).length > 0).length;
  // Problems first, then by name.
  const order: Record<Health, number> = { offline: 0, reconnecting: 1, online: 2 };
  const sorted = [...cameras].sort(
    (a, b) => order[healthOf(status[a.id])] - order[healthOf(status[b.id])] || a.name.localeCompare(b.name),
  );

  const rows = sorted.map((c) => {
    const s = status[c.id];
    const h = HEALTH[healthOf(s)];
    const errs = configErrors(s);
    return [
      <Link key="n" href={`/operational/${encodeURIComponent(c.id)}`} className="flex flex-col font-extrabold text-ink hover:text-accent">
        {c.name}
        <span className="text-xs font-semibold text-muted">{c.area ?? "No area"}</span>
      </Link>,
      <Badge key="h" tone={h.tone}>{h.label}</Badge>,
      s ? s.fps.toFixed(1) : "—",
      ago(s?.lastFrameAt, now),
      s ? String(s.restarts) : "—",
      errs.length ? (
        <Link key="e" href={`/config/cameras/${encodeURIComponent(c.id)}/zones`} className="font-bold text-crit hover:underline" title={errs.map(([, e]) => e).join("\n")}>
          {errs.length} rejected · fix zones
        </Link>
      ) : (
        <span key="e" className="text-muted">OK</span>
      ),
    ];
  });

  return (
    <RequireRole min="MANAGER">
      <SetupTabs />
      <PageHeader
        title="Health & streams"
        subtitle={paused ? "Live status paused: showing the last snapshot." : "What the engine reports for each camera, updated live. Problems first."}
      />
      <Tiles>
        <Tile label="Online" value={counts.online} sub={`of ${cameras.length} cameras`} />
        <Tile label="Reconnecting" value={counts.reconnecting} sub="Frames slow or missing" />
        <Tile label="Offline" value={counts.offline} sub="No status from the engine" />
        <Tile label="Config rejected" value={rejected} sub="Cameras with a refused use case" />
      </Tiles>
      <Card title="Cameras" subtitle="Click a camera to open it. Rejected configs link to their zones.">
        <Table
          head={["Camera", "Stream", "FPS", "Last frame", "Restarts", "Use case config"]}
          align={["left", "left", "right", "right", "right", "left"]}
          rows={rows}
          empty={camerasQuery.isLoading ? "Loading cameras…" : "No cameras yet."}
        />
      </Card>
    </RequireRole>
  );
}
