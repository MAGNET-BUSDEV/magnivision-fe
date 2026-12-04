"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Camera, LayoutGrid, Map as MapIcon, Plus, Search } from "lucide-react";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import type { CameraViewDto, UseCaseDto } from "@/api/generated/magniVisionAPI.schemas";
import type { CameraStatus } from "@/contract/web";
import { useStatus } from "@/live";
import { Badge, BTN_PRIMARY, GLASS_SURFACE, InfoNote, PageHeader, Segmented } from "@/components/ui";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { AreasMap } from "@/features/map/AreasMap";
import { cameraUseCases, firstConfigError, readUseCaseLive } from "@/lib/camera-usecases";
import { getUseCaseUi } from "@/usecases/registry";

type Health = "online" | "paused" | "offline";
const healthOf = (s: CameraStatus | null | undefined): Health => (!s ? "offline" : s.state?.toUpperCase() === "RUNNING" ? "online" : "paused");
const HEALTH: Record<Health, { label: string; tone: "good" | "warn" | "off" }> = {
  online: { label: "Online", tone: "good" },
  paused: { label: "Reconnecting", tone: "warn" },
  offline: { label: "Offline", tone: "off" },
};

// The engine's latest still for a camera card, refreshed every few seconds (GET /cameras/:id/frame).
function Thumbnail({ camera, online }: { camera: CameraViewDto; online: boolean }) {
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!online) return;
    const t = setInterval(() => {
      setFailed(false);
      setTick((n) => n + 1);
    }, 5000);
    return () => clearInterval(t);
  }, [online]);
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#34314f_0%,#1b1a2e_100%)]">
      {online && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- the engine's JPEG frame, behind the session cookie
        <img
          src={`/api/v1/cameras/${encodeURIComponent(camera.id)}/frame?t=${tick}`}
          alt={`Latest frame ${camera.name}`}
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center">
          <Camera aria-hidden className="size-7 text-white/30" />
        </span>
      )}
    </div>
  );
}

function CameraCard({ camera, status, catalog }: { camera: CameraViewDto; status: CameraStatus | null | undefined; catalog: Map<string, UseCaseDto> }) {
  const health = healthOf(status);
  const ucs = cameraUseCases(camera);
  const rejected = firstConfigError(status);
  return (
    <Link
      href={`/operational/${encodeURIComponent(camera.id)}`}
      className={`${GLASS_SURFACE} group flex min-w-0 flex-col gap-3.5 rounded-3xl p-4 transition-transform hover:-translate-y-0.5 ${
        rejected ? "shadow-[0_0_0_2px_#d92d20,0_12px_32px_rgba(27,26,46,0.06)]" : ""
      }`}
    >
      <Thumbnail camera={camera} online={health !== "offline"} />
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-base font-extrabold text-ink">{camera.name}</span>
          <span className="truncate text-[13px] text-muted">
            {camera.area ?? "No area"} · <span className="font-mono">{camera.id}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <Badge tone={camera.enabled ? HEALTH[health].tone : "off"}>{camera.enabled ? HEALTH[health].label : "Inactive"}</Badge>
          {rejected && <Badge tone="crit">Config rejected</Badge>}
        </span>
      </div>
      <div className="flex flex-col gap-2.5 border-t border-ink/[0.08] pt-3">
        {ucs.length === 0 ? (
          <p className="text-sm text-muted">No use case installed on this camera yet.</p>
        ) : (
          ucs.map((u) => {
            const { CardSummary } = getUseCaseUi(u.useCase);
            return (
              <div key={u.useCase} className="rounded-2xl border border-ink/[0.06] bg-white/70 px-3 py-2.5">
                <CardSummary useCaseId={u.useCase} useCase={catalog.get(u.useCase)} live={readUseCaseLive(status, u.useCase)} enabled={u.enabled} />
              </div>
            );
          })
        )}
      </div>
      <span className="mt-auto inline-flex items-center gap-1 text-sm font-extrabold text-accent group-hover:underline">
        Open camera <ArrowRight aria-hidden className="size-4" />
      </span>
    </Link>
  );
}

function ViewSwitch({ view }: { view: "grid" | "map" }) {
  const item = (v: "grid" | "map", label: string, Icon: typeof Camera) => (
    <Link
      href={v === "map" ? "/operational?view=map" : "/operational"}
      aria-current={view === v ? "page" : undefined}
      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[9px] px-3 text-[13px] whitespace-nowrap ${
        view === v ? "bg-ink font-extrabold text-white" : "font-bold text-ink-2 hover:bg-white"
      }`}
    >
      <Icon aria-hidden className="size-4" />
      {label}
    </Link>
  );
  return (
    <nav aria-label="View" className="inline-flex gap-0.5 rounded-xl border border-ink/[0.06] bg-white/[0.65] p-1">
      {item("grid", "Grid", LayoutGrid)}
      {item("map", "Map", MapIcon)}
    </nav>
  );
}

// Areas (camera-centric): every camera with a summary of each use case it runs (contract v0.7+, spec §3.5 A), as a grid
// or on the site map.
export function OperationalPage({ view = "grid", cam }: { view?: "grid" | "map"; cam?: string }) {
  const { me } = useMe();
  const camerasQuery = useCamerasList();
  const usecasesQuery = useUsecasesList();
  const { cameras: liveStatus } = useStatus();
  const [area, setArea] = useState("ALL");
  const [health, setHealth] = useState<"ALL" | Health>("ALL");
  const [useCase, setUseCase] = useState("ALL");
  const [q, setQ] = useState("");

  const cameras = camerasQuery.data ?? [];
  const catalog = new Map((usecasesQuery.data ?? []).map((u) => [u.id, u]));
  const areas = Array.from(new Set(cameras.map((c) => c.area).filter(Boolean))) as string[];
  const usedUseCases = Array.from(new Set(cameras.flatMap((c) => cameraUseCases(c).map((u) => u.useCase)))).sort();
  const needle = q.trim().toLowerCase();

  const shown = cameras.filter(
    (c) =>
      (area === "ALL" || c.area === area) &&
      (health === "ALL" || healthOf(liveStatus[c.id]) === health) &&
      (useCase === "ALL" || cameraUseCases(c).some((u) => u.useCase === useCase)) &&
      (!needle || c.name.toLowerCase().includes(needle) || c.id.toLowerCase().includes(needle)),
  );
  const online = cameras.filter((c) => healthOf(liveStatus[c.id]) === "online").length;

  return (
    <>
      <PageHeader
        title="Areas"
        subtitle={
          camerasQuery.isLoading
            ? "Loading cameras…"
            : `${cameras.length} cameras, ${online} online. ${view === "map" ? "Each pin is a camera on the site." : "Each card shows what every use case on the camera sees right now."}`
        }
      >
        {roleAtLeast(me?.role ?? "USER", "SUPERADMIN") && (
          <Link href="/config/cameras/new" className={BTN_PRIMARY}>
            <Plus aria-hidden className="size-[18px]" /> Set up camera
          </Link>
        )}
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <ViewSwitch view={view} />
        <Segmented
          label="Filter by area"
          value={area}
          onChange={setArea}
          options={[{ value: "ALL", label: "All areas" }, ...areas.map((a) => ({ value: a, label: a }))]}
        />
        <Segmented
          label="Filter by status"
          value={health}
          onChange={(v) => setHealth(v as typeof health)}
          options={[
            { value: "ALL", label: "All" },
            { value: "online", label: "Online" },
            { value: "paused", label: "Reconnecting" },
            { value: "offline", label: "Offline" },
          ]}
        />
        <select
          aria-label="Filter by use case"
          value={useCase}
          onChange={(e) => setUseCase(e.target.value)}
          className="h-[42px] cursor-pointer rounded-xl border border-ink/[0.06] bg-white/[0.65] px-3 text-[13px] font-extrabold text-ink focus:ring-2 focus:ring-accent/30 focus:outline-none"
        >
          <option value="ALL">All use cases</option>
          {usedUseCases.map((id) => (
            <option key={id} value={id}>
              {catalog.get(id)?.label ?? id}
            </option>
          ))}
        </select>
        <label className="ml-auto flex h-[42px] w-full items-center gap-2 rounded-xl border border-ink/[0.06] bg-white/[0.65] px-3 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25 sm:w-56">
          <Search aria-hidden className="size-4 shrink-0 text-muted" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search cameras"
            placeholder="Search name or ID"
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-ink outline-none placeholder:text-muted"
          />
        </label>
      </div>

      {view === "map" ? (
        <AreasMap cameras={shown} status={liveStatus} catalog={usecasesQuery.data ?? []} initialCamera={cam} />
      ) : (
      <>
      <div className="mb-5">
        <InfoNote>Open a camera to see each use case in detail, switch use cases on or off, and edit their zones.</InfoNote>
      </div>

      {shown.length === 0 ? (
        <div className={`${GLASS_SURFACE} rounded-3xl py-16 text-center text-sm font-semibold text-muted`}>
          {camerasQuery.isLoading ? "Loading cameras…" : "No cameras match the filters."}
        </div>
      ) : (
        <section aria-label="Cameras" className="mb-5 grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((c) => (
            <CameraCard key={c.id} camera={c} status={liveStatus[c.id]} catalog={catalog} />
          ))}
        </section>
      )}
      </>
      )}
    </>
  );
}
