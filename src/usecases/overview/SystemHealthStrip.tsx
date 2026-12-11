"use client";

import { useState } from "react";
import Link from "next/link";
import { Activity, BadgeCheck, Camera, HardDrive, Settings2 } from "lucide-react";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { useLicenseGet } from "@/api/generated/license/license";
import { useHealthCheck } from "@/api/generated/health/health";
import { useDiskWarnings, useStatus } from "@/live";
import { firstConfigError } from "@/lib/camera-usecases";
import { GLASS_SURFACE } from "@/components/ui";

type Tone = "good" | "warn" | "crit" | "off";
const TONE: Record<Tone, { dot: string; ink: string }> = {
  good: { dot: "bg-good", ink: "text-good-ink" },
  warn: { dot: "bg-warn", ink: "text-gold-ink" },
  crit: { dot: "bg-crit", ink: "text-crit-ink" },
  off: { dot: "bg-off", ink: "text-ink-2" },
};

const LICENCE_LABEL: Record<string, string> = {
  ACTIVE: "Active",
  GRACE: "Grace period",
  EXPIRED: "Expired",
  UNLICENSED: "No licence",
  INVALID: "Invalid",
  MACHINE_MISMATCH: "Wrong machine",
  CLOCK_TAMPERED: "Clock changed",
};

function Cell({ Icon, label, tone, value, detail, href }: { Icon: typeof Camera; label: string; tone: Tone; value: string; detail: string; href: string }) {
  return (
    <Link href={href} className="flex min-w-0 flex-col gap-1 rounded-2xl border border-line-soft bg-white/70 px-4 py-3 transition-colors hover:bg-white">
      <span className="flex items-center gap-2 text-[13px] font-bold text-muted">
        <Icon aria-hidden className="size-4" />
        {label}
      </span>
      <span className="flex items-center gap-2">
        <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${TONE[tone].dot}`} />
        <span className={`truncate text-[17px] font-extrabold ${tone === "good" || tone === "off" ? "text-ink" : TONE[tone].ink}`}>{value}</span>
      </span>
      <span className="truncate text-[13px] text-ink-2">{detail}</span>
    </Link>
  );
}

/**
 * Superadmin only: the state of this client's server at a glance, above the same "Today" a manager sees.
 * The superadmin is the Magnet technician who comes to this server when something is wrong.
 */
export function SystemHealthStrip() {
  const cameras = useCamerasList().data ?? [];
  const { cameras: live } = useStatus();
  const licence = useLicenseGet({ query: { refetchInterval: 60_000 } }).data;
  const health = useHealthCheck({ query: { refetchInterval: 30_000, retry: false } });
  const [disk, setDisk] = useState<{ path: string; usedPercent: number; severity: "warning" | "critical" } | null>(null);
  useDiskWarnings((w) => setDisk((d) => (!d || w.usedPercent >= d.usedPercent ? w : d)));

  // Cameras: reporting, reconnecting, offline, outside their AI schedule.
  const enabled = cameras.filter((c) => c.enabled);
  let running = 0;
  let reconnecting = 0;
  let offline = 0;
  let scheduled = 0;
  let rejected = 0;
  for (const c of enabled) {
    const s = live[c.id];
    if (!s) offline++;
    else if (s.state.toLowerCase() === "scheduled_off") scheduled++;
    else if (s.state !== "RUNNING") reconnecting++;
    else running++;
    if (s && firstConfigError(s)) rejected++;
  }
  const camTone: Tone = offline ? "crit" : reconnecting ? "warn" : "good";
  const camDetail = [reconnecting && `${reconnecting} reconnecting`, offline && `${offline} offline`, scheduled && `${scheduled} outside schedule`].filter(Boolean).join(" · ") || "All cameras reporting";

  // Licence.
  const licTone: Tone = !licence ? "off" : !licence.active ? "crit" : licence.status === "GRACE" || licence.expiringSoon || licence.overQuota.cameras > 0 ? "warn" : "good";
  const licValue = licence ? (LICENCE_LABEL[licence.status] ?? licence.status) : "Not available";
  const licDetail = !licence
    ? "Licence status could not be read"
    : licence.daysRemaining != null
      ? `${licence.daysRemaining} day${licence.daysRemaining === 1 ? "" : "s"} left${licence.customer ? ` · ${licence.customer}` : ""}`
      : (licence.customer ?? "No end date");

  // Server: the API's service checks (database, cache, engine …) plus the latest disk warning from the socket.
  const details = health.data?.details ?? (health.error as { details?: Record<string, { status: string }> } | null)?.details ?? {};
  const down = Object.entries(details).filter(([, v]) => v.status !== "up").map(([k]) => k);
  const srvTone: Tone = health.isError && !down.length ? "crit" : down.length ? "crit" : disk ? (disk.severity === "critical" ? "crit" : "warn") : health.data ? "good" : "off";
  const srvValue = health.isLoading ? "Checking…" : down.length ? `${down.join(", ")} down` : health.isError ? "API not healthy" : disk ? `Disk ${Math.round(disk.usedPercent)}%` : "Services up";
  const srvDetail = disk ? `${disk.path} · ${disk.severity}` : `${Object.keys(details).length || "No"} service checks · disk OK`;

  return (
    <section aria-labelledby="system-h" className={`${GLASS_SURFACE} mb-5 rounded-3xl p-4 sm:p-[22px]`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="system-h" className="text-[18px] font-extrabold tracking-[-0.01em] text-ink">
          System health
        </h2>
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-extrabold">
          <Link href="/config/camera-health" className="text-accent hover:underline">
            Health & streams
          </Link>
          <Link href="/system-log/system-events" className="text-accent hover:underline">
            System log
          </Link>
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 xl:grid-cols-4">
        <Cell Icon={Camera} label="Cameras" tone={camTone} value={`${running + scheduled} of ${enabled.length} OK`} detail={camDetail} href="/config/camera-health" />
        <Cell Icon={Settings2} label="AI configs" tone={rejected ? "warn" : "good"} value={rejected ? `${rejected} rejected` : "All applied"} detail={rejected ? "Engine refused a config; open the camera to fix it" : "Every camera runs its saved settings"} href="/config/cameras" />
        <Cell Icon={BadgeCheck} label="Licence" tone={licTone} value={licValue} detail={licDetail} href="/config/site" />
        <Cell Icon={srvTone === "good" ? Activity : HardDrive} label="Server" tone={srvTone} value={srvValue} detail={srvDetail} href="/system-log/system-events" />
      </div>
    </section>
  );
}
