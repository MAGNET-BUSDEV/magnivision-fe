"use client";

import { useCamerasList } from "@/api/generated/cameras/cameras";
import { useReportsEventStats } from "@/api/generated/reports/reports";
import { useSiteSettingsGet } from "@/api/generated/site-settings/site-settings";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { DESTINATIONS } from "@/components/nav";
import { cameraUseCases, configErrors } from "@/lib/camera-usecases";
import { localDayRange } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { useStatus } from "@/live";

// Magnivision Console data. One installation serves one client site today, so the console is built from this site's
// own APIs (cameras, live status, use cases, today's event stats). Other partner sites are listed by name as
// "not connected" until the backend can serve several sites (`GET /sites` with health, see docs/BE-REQUESTS.md #10).

export const CURRENT_SITE_ID = "current";

export type SiteHealth = "down" | "degraded" | "onboarding" | "healthy" | "unknown";
export type ProblemLevel = "critical" | "warning" | "info";

export type SiteProblem = {
  id: string;
  level: ProblemLevel;
  title: string;
  /** What the client loses while this lasts. */
  impact: string;
  /** Where to fix it inside the site. */
  href: string;
};

export type SiteUseCase = { id: string; label: string; used: number; quota: number | null; licensed: boolean };

export type SiteCamera = { id: string; name: string; area: string | null; state: "online" | "reconnecting" | "offline"; lastFrameAt: number | null };

export type ConsoleSite = {
  id: string;
  name: string;
  location: string | null;
  /** False for partner sites this installation cannot reach yet. */
  connected: boolean;
  loading: boolean;
  health: SiteHealth;
  camerasTotal: number;
  camerasOnline: number;
  cameras: SiteCamera[];
  useCases: SiteUseCase[];
  criticalToday: number;
  warningsToday: number;
  problems: SiteProblem[];
};

const LEVEL_RANK: Record<ProblemLevel, number> = { critical: 0, warning: 1, info: 2 };
const HEALTH_RANK: Record<SiteHealth, number> = { down: 0, degraded: 1, onboarding: 2, unknown: 3, healthy: 4 };

export const HEALTH_LABEL: Record<SiteHealth, string> = {
  down: "Down",
  degraded: "Degraded",
  onboarding: "Onboarding",
  healthy: "Healthy",
  unknown: "Checking",
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const namesOf = (list: { name: string }[]) =>
  list.length <= 3 ? list.map((c) => c.name).join(", ") : `${list.slice(0, 3).map((c) => c.name).join(", ")} and ${list.length - 3} more`;

/** This site, as the console sees it. */
export function useCurrentSite(): ConsoleSite {
  const today = useToday();
  const site = useSiteSettingsGet();
  const camerasQuery = useCamerasList();
  const usecasesQuery = useUsecasesList();
  const stats = useReportsEventStats({ ...localDayRange(today), bucket: "day", groupBy: "severity" }, { query: { refetchInterval: 60_000 } });
  const { cameras: status, paused } = useStatus();

  const list = camerasQuery.data ?? [];
  const statusIn = Object.keys(status).length > 0 || paused;
  const cameras: SiteCamera[] = list.map((c) => {
    const s = status[c.id];
    const state = !s ? "offline" : s.state?.toUpperCase() === "RUNNING" ? "online" : "reconnecting";
    return { id: c.id, name: c.name, area: c.area ?? null, state, lastFrameAt: s?.lastFrameAt ?? null };
  });
  // "Reporting" matches the live pill: the engine has a status for the camera (running or reconnecting).
  const online = cameras.filter((c) => c.state !== "offline");
  const offline = cameras.filter((c) => c.state === "offline");
  const reconnecting = cameras.filter((c) => c.state === "reconnecting");
  const rejected = list.filter((c) => configErrors(status[c.id]).length > 0);
  const notSetUp = list.filter((c) => cameraUseCases(c, true).length === 0);

  let criticalToday = 0;
  let warningsToday = 0;
  for (const r of stats.data?.rows ?? []) {
    const sev = String(r.group?.["severity"] ?? "").toLowerCase();
    if (sev === "critical") criticalToday += r.count;
    if (sev === "warning") warningsToday += r.count;
  }

  const useCases: SiteUseCase[] = (usecasesQuery.data ?? [])
    .filter((u) => u.assignable !== false && u.licensed)
    .map((u) => ({ id: u.id, label: u.label, used: u.used, quota: u.quota ?? null, licensed: u.licensed }));

  const problems: SiteProblem[] = [];
  const engineDown = statusIn && !paused && list.length > 0 && online.length === 0;
  if (statusIn && !paused) {
    if (engineDown) {
      problems.push({
        id: "engine",
        level: "critical",
        title: "Engine offline · no camera reporting",
        impact: `All ${plural(list.length, "camera")}, all alerts stopped`,
        href: "/config/camera-health",
      });
    } else if (offline.length) {
      problems.push({
        id: "offline",
        level: offline.length * 2 >= list.length ? "critical" : "warning",
        title: `${plural(offline.length, "camera")} offline`,
        impact: namesOf(offline),
        href: "/config/camera-health",
      });
    }
    if (reconnecting.length) {
      problems.push({
        id: "reconnecting",
        level: "warning",
        title: `${plural(reconnecting.length, "camera")} reconnecting`,
        impact: `Frames slow or missing on ${namesOf(reconnecting)}`,
        href: "/config/camera-health",
      });
    }
  }
  if (rejected.length) {
    problems.push({
      id: "rejected",
      level: "warning",
      title: `${plural(rejected.length, "camera config")} rejected by the engine`,
      impact: `The engine runs the previous zones on ${namesOf(rejected)}`,
      href: "/config/camera-health",
    });
  }
  const full = useCases.filter((u) => u.quota != null && u.used >= u.quota);
  if (full.length) {
    problems.push({
      id: "quota",
      level: "info",
      title: `Licence quota full · ${full.map((u) => u.label).join(", ")}`,
      impact: "No more cameras can run these use cases",
      href: "/config/usecases",
    });
  }
  if (list.length > 0 && notSetUp.length) {
    problems.push({
      id: "setup",
      level: "info",
      title: `Setup: ${plural(notSetUp.length, "camera")} without a use case`,
      impact: `${namesOf(notSetUp)} record video but raise no alerts`,
      href: "/config/cameras",
    });
  }
  if (criticalToday > 0) {
    problems.push({
      id: "critical-today",
      level: "warning",
      title: `${plural(criticalToday, "critical alert")} today`,
      impact: "Check that the site team has handled them",
      href: "/events",
    });
  }
  problems.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level]);

  const loading = camerasQuery.isLoading || (!statusIn && !camerasQuery.isError);
  let health: SiteHealth = "healthy";
  if (loading) health = "unknown";
  else if (engineDown) health = "down";
  else if (problems.some((p) => p.id === "offline" || p.id === "rejected" || p.id === "reconnecting")) health = "degraded";
  else if (list.length === 0 || notSetUp.length === list.length) health = "onboarding";

  return {
    id: CURRENT_SITE_ID,
    name: site.data?.siteName || "This site",
    location: site.data?.brandSubtitle ?? null,
    connected: true,
    loading,
    health,
    camerasTotal: list.length,
    camerasOnline: online.length,
    cameras,
    useCases,
    criticalToday,
    warningsToday,
    problems,
  };
}

const notConnected = (d: (typeof DESTINATIONS)[number]): ConsoleSite => ({
  id: d.id,
  name: d.name,
  location: d.location,
  connected: false,
  loading: false,
  health: "unknown",
  camerasTotal: 0,
  camerasOnline: 0,
  cameras: [],
  useCases: [],
  criticalToday: 0,
  warningsToday: 0,
  problems: [],
});

/** Every client site the console knows, the ones that need help first; partner sites without a connection last. */
export function useConsoleSites(): { sites: ConsoleSite[]; current: ConsoleSite } {
  const site = useCurrentSite();
  // This installation is the partner marked `active` in the partner list (Taman Safari Bogor). Its name and location
  // come from that entry, so it stays one connected client even when Site settings is missing or names it differently.
  const home = DESTINATIONS.find((d) => d.name.toLowerCase() === site.name.toLowerCase()) ?? DESTINATIONS.find((d) => d.active);
  const current: ConsoleSite = home ? { ...site, name: home.name, location: home.location } : site;
  const others = DESTINATIONS.filter((d) => d.id !== home?.id).map(notConnected);
  const sites = [current, ...others].sort(
    (a, b) => Number(b.connected) - Number(a.connected) || HEALTH_RANK[a.health] - HEALTH_RANK[b.health] || a.name.localeCompare(b.name),
  );
  return { sites, current };
}

export const siteInitials = (name: string) =>
  name
    .split(/[\s&]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";
