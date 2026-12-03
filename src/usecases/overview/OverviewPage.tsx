"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Banknote, Car, CheckCircle2, Maximize2, Minus, Plus, Target, Utensils, Video, XCircle } from "lucide-react";
import {
  useReportsEventStats,
  useReportsIntervalStats,
  useReportsMetricSeries,
} from "@/api/generated/reports/reports";
import { useEventsList } from "@/api/generated/events/events";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import type { EventRowDto } from "@/api/generated/magniVisionAPI.schemas";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast, type Role } from "@/auth/roles";
import { ManagementPanel } from "./ManagementPanel";
import { useStatus } from "@/live";
import type { CameraStatus } from "@/contract/web";
import { placeCameras } from "./camera-map";
import { Badge, BTN_PRIMARY, BTN_SECONDARY, Card, GLASS_SURFACE, PageHeader, SeverityBadge, Table } from "@/components/ui";
import { HourlyBars } from "@/components/client";
import { CsvLink } from "@/components/CsvLink";
import { EvidenceButton } from "@/components/EvidenceButton";
import { fillBuckets } from "@/lib/buckets";
import { fmtLocalTime, localDayRange, localHour, siteTimeZone, siteZoneLabel } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { fmtNum, operatingHours } from "@/lib/util";

const ATTENTION_LIMIT = 5;

const typeLabel = (t: string) => t.replace(/_/g, " ");
const sentence = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const isCrit = (s: string) => s === "critical" || s === "CRITICAL";
const isWarn = (s: string) => s === "warning" || s === "WARNING";

function greeting(): string {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: siteTimeZone(), hour: "2-digit", hourCycle: "h23" }).format(new Date()),
  );
  if (h < 11) return "Good morning";
  if (h < 15) return "Good afternoon";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function OverviewPage({ date: picked }: { date?: string }) {
  const today = useToday();
  const date = picked ?? today;
  const isToday = date === today;
  const day = localDayRange(date);
  const withDate = (href: string) => (isToday ? href : `${href}?date=${date}`);
  const { me } = useMe();

  // Crossings
  const crossingsQuery = useReportsEventStats({
    ...day,
    bucket: "day",
    types: "vehicle_crossing,horse_crossing",
    groupBy: "type,data.direction",
  });

  // Alerts
  const alertsQuery = useReportsEventStats({
    ...day,
    bucket: "day",
    groupBy: "severity",
  });

  // Events per hour by severity (chart)
  const hourlyQuery = useReportsEventStats({
    ...day,
    bucket: "hour",
    groupBy: "severity",
  });

  // Desk Unattended
  const unattendedQuery = useReportsIntervalStats({
    ...day,
    bucket: "day",
    kind: "desk_unattended",
  });

  // Occupancy series (5m peak)
  const occupancyQuery = useReportsMetricSeries({
    ...day,
    bucket: "5m",
    name: "occupancy",
    agg: "max",
  });

  // Restaurant tables
  const tablesQuery = useReportsIntervalStats({
    ...day,
    bucket: "day",
    kind: "table_session",
  });

  // Recent events stream
  const recentEventsQuery = useEventsList({
    ...day,
    limit: 20,
  });

  const camerasQuery = useCamerasList();
  const { cameras: liveStatus } = useStatus();

  const metrics = useMemo(() => {
    let vehicleEntries = 0;
    let vehicleExits = 0;
    let horseDepartures = 0;
    let horseReturns = 0;

    for (const r of crossingsQuery.data?.rows ?? []) {
      const type = r.group?.["type"];
      const dir = r.group?.["data.direction"];
      if (type === "vehicle_crossing") {
        if (dir === "ENTRY") vehicleEntries += r.count;
        if (dir === "EXIT") vehicleExits += r.count;
      } else if (type === "horse_crossing") {
        if (dir === "DEPARTURE") horseDepartures += r.count;
        if (dir === "RETURN") horseReturns += r.count;
      }
    }

    let warningAlerts = 0;
    let criticalAlerts = 0;
    let totalEvents = 0;
    for (const r of alertsQuery.data?.rows ?? []) {
      totalEvents += r.count;
      const sev = String(r.group?.["severity"] ?? "");
      if (isWarn(sev)) warningAlerts += r.count;
      if (isCrit(sev)) criticalAlerts += r.count;
    }

    let unattendedSec = 0;
    for (const r of unattendedQuery.data?.rows ?? []) unattendedSec += r.totalSec ?? 0;

    let peakOccupancy = 0;
    let peakTime = "—";
    for (const r of occupancyQuery.data?.rows ?? []) {
      if (r.value !== undefined && r.value > peakOccupancy) {
        peakOccupancy = r.value;
        peakTime = fmtLocalTime(r.bucketStart);
      }
    }

    let seatedTables = 0;
    let totalStaySec = 0;
    for (const r of tablesQuery.data?.rows ?? []) {
      seatedTables += r.count;
      totalStaySec += (r.avgSec ?? 0) * r.count;
    }
    const avgStayMinutes = seatedTables > 0 ? Math.round(totalStaySec / seatedTables / 60) : 0;

    return {
      vehicleEntries,
      vehicleExits,
      horseDepartures,
      horseReturns,
      warningAlerts,
      criticalAlerts,
      totalEvents,
      unattendedMinutes: Math.round(unattendedSec / 60),
      peakOccupancy,
      peakTime,
      seatedTables,
      avgStayMinutes,
    };
  }, [crossingsQuery.data, alertsQuery.data, unattendedQuery.data, occupancyQuery.data, tablesQuery.data]);

  const hourly = useMemo(() => {
    const filled = fillBuckets(hourlyQuery.data?.rows ?? [], day.from, day.to, "hour", (bucketStart) => ({
      bucketStart,
      count: 0,
      group: {},
    }));
    const byHour = new Map<string, { hour: string; critical: number; warning: number; info: number }>();
    for (const r of filled) {
      const h = String(Number(localHour(r.bucketStart)));
      const cur = byHour.get(h) ?? { hour: h, critical: 0, warning: 0, info: 0 };
      const sev = String((r.group as Record<string, unknown> | undefined)?.["severity"] ?? "");
      if (isCrit(sev)) cur.critical += r.count;
      else if (isWarn(sev)) cur.warning += r.count;
      else if (sev) cur.info += r.count;
      byHour.set(h, cur);
    }
    const rows = Array.from(byHour.values()).sort((a, b) => Number(a.hour) - Number(b.hour));
    const trimmed = operatingHours(rows, (r) => r.critical + r.warning + r.info === 0);
    let peak: { hour: string; total: number } | null = null;
    for (const r of trimmed) {
      const total = r.critical + r.warning + r.info;
      if (total > 0 && (!peak || total > peak.total)) peak = { hour: r.hour, total };
    }
    return { rows: trimmed, peak };
  }, [hourlyQuery.data, day.from, day.to]);

  const recentEvents = recentEventsQuery.data?.rows ?? [];

  // Needs attention: warning/critical events of the day (critical first), then cameras not reporting (today only).
  const attention = useMemo(() => {
    const events = recentEvents
      .filter((e) => isCrit(e.severity) || isWarn(e.severity))
      .sort((a, b) => Number(isCrit(b.severity)) - Number(isCrit(a.severity)) || b.time.localeCompare(a.time))
      .slice(0, ATTENTION_LIMIT);
    const offline = isToday
      ? (camerasQuery.data ?? []).filter((c) => c.enabled && liveStatus[c.id] === null)
      : [];
    return { events, offline };
  }, [recentEvents, camerasQuery.data, liveStatus, isToday]);

  type CamState = "crit" | "warn" | "off" | "on";
  const RANK: Record<CamState, number> = { crit: 0, off: 1, warn: 2, on: 3 };

  // Status of every enabled camera: worst of today's events and the live state (offline only for today).
  const camRows = useMemo(() => {
    const list = (camerasQuery.data ?? []).filter((c) => c.enabled);
    const worstEvent = new Map<string, EventRowDto>();
    for (const e of attention.events) {
      if (!e.cameraId) continue;
      const cur = worstEvent.get(e.cameraId);
      if (!cur || (isCrit(e.severity) && !isCrit(cur.severity))) worstEvent.set(e.cameraId, e);
    }
    return list
      .map((c) => {
        const st: CameraStatus | null | undefined = liveStatus[c.id];
        const ev = worstEvent.get(c.id) ?? null;
        let state: CamState = "on";
        if (ev && isCrit(ev.severity)) state = "crit";
        else if (isToday && st === null) state = "off";
        else if (ev || (isToday && st && st.state !== "RUNNING")) state = "warn";
        return { camera: c, status: st, event: ev, state };
      })
      .sort((a, b) => RANK[a.state] - RANK[b.state] || a.camera.name.localeCompare(b.camera.name));
  }, [camerasQuery.data, liveStatus, attention.events, isToday]);

  // Problem cameras get a number, shared by the map pin and the list row.
  const problems = camRows.filter((r) => r.state !== "on");
  const numberOf = new Map(problems.map((r, i) => [r.camera.id, i + 1]));
  const counts = { crit: 0, warn: 0, off: 0, on: 0 } as Record<CamState, number>;
  for (const r of camRows) counts[r.state] += 1;

  const [filter, setFilter] = useState<CamState | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Start zoomed in on the main road (where the cameras are); "Fit" shows the whole map.
  const [zoom, setZoom] = useState(1.5);
  const mapRef = useRef<HTMLDivElement>(null);

  const shown = filter ? camRows.filter((r) => r.state === filter) : camRows;
  const { placed, unplaced } = placeCameras(shown.map((r) => r.camera));
  const allUnplaced = placeCameras(camRows.map((r) => r.camera)).unplaced;
  const rowById = new Map(camRows.map((r) => [r.camera.id, r]));
  const focus = (() => {
    const pts = placed.filter((p) => p.camera.id === selectedId).map((p) => p.point);
    const src = pts.length ? pts : placed.map((p) => p.point);
    if (!src.length) return { x: 60, y: 60 };
    return { x: src.reduce((a, p) => a + p.x, 0) / src.length, y: src.reduce((a, p) => a + p.y, 0) / src.length };
  })();
  // Keep the focus point (selected camera, else all cameras) in view when the zoom changes.
  useEffect(() => {
    const el = mapRef.current;
    const inner = el?.firstElementChild as HTMLElement | null;
    if (!el || !inner) return;
    el.scrollTo({
      left: inner.offsetLeft + (focus.x / 100) * inner.offsetWidth - el.clientWidth / 2,
      top: (focus.y / 100) * inner.offsetHeight - el.clientHeight / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recentre on zoom (and first data) only, not on every pin update
  }, [zoom, placed.length]);
  const selected = (selectedId && rowById.get(selectedId)) || problems[0] || null;
  const listRows = filter ? shown.filter((r) => r.state !== "on" || filter === "on") : problems;
  const online = camRows.filter((r) => r.status).length;
  const firstName = me?.name?.split(/\s+/)[0];

  const STATE: Record<CamState, { label: string; dot: string; chip: string }> = {
    crit: { label: "Critical", dot: "bg-crit", chip: "bg-crit-bg text-crit-ink" },
    warn: { label: "Warning", dot: "bg-warn", chip: "bg-warn-bg text-gold-ink" },
    off: { label: "Offline", dot: "bg-off", chip: "bg-off-bg text-[#3b3d52]" },
    on: { label: "Online", dot: "bg-good", chip: "bg-good-bg text-good" },
  };
  const rowTitle = (r: (typeof camRows)[number]) =>
    r.event ? sentence(typeLabel(r.event.type)) : r.state === "off" ? "Camera not reporting" : r.state === "warn" ? "Camera paused" : "Normal";
  const rowMeta = (r: (typeof camRows)[number]) =>
    r.event ? `${r.camera.name} · ${fmtLocalTime(r.event.time).slice(0, 5)}` : r.status ? `${r.camera.name} · ${r.status.fps.toFixed(1)} fps` : r.camera.name;

  const areas = [
    {
      href: withDate("/vehicles"),
      label: "Gate",
      Icon: Car,
      value: fmtNum(metrics.vehicleEntries),
      unit: "vehicles in",
      note: `${fmtNum(metrics.vehicleExits)} out · ${fmtNum(metrics.vehicleEntries - metrics.vehicleExits)} on site`,
      noteCls: "text-muted",
      loading: crossingsQuery.isLoading,
    },
    {
      href: withDate("/cashier"),
      label: "Counters",
      Icon: Banknote,
      value: `${metrics.unattendedMinutes}`,
      unit: "min unattended",
      note: metrics.unattendedMinutes > 0 ? "desks without a cashier today" : "always staffed",
      noteCls: metrics.unattendedMinutes > 0 ? "text-crit-ink" : "text-good-ink",
      loading: unattendedQuery.isLoading,
    },
    {
      href: withDate("/restaurant"),
      label: "Food court",
      Icon: Utensils,
      value: `${metrics.peakOccupancy}`,
      unit: "guests at peak",
      note:
        metrics.peakTime !== "—"
          ? `at ${metrics.peakTime} · ${fmtNum(metrics.seatedTables)} tables${metrics.avgStayMinutes > 0 ? ` · avg ${metrics.avgStayMinutes} min` : ""}`
          : "no visits yet",
      noteCls: "text-gold-ink",
      loading: occupancyQuery.isLoading,
    },
    {
      href: withDate("/rides"),
      label: "Rides",
      Icon: Target,
      value: fmtNum(metrics.horseDepartures),
      unit: "departures",
      note: `${fmtNum(metrics.horseReturns)} back · ${fmtNum(metrics.horseDepartures - metrics.horseReturns)} on the ride`,
      noteCls: "text-muted",
      loading: crossingsQuery.isLoading,
    },
  ];

  const topCameras = (() => {
    const byCam = new Map<string, number>();
    for (const e of recentEvents) {
      const name = e.cameraName ?? e.cameraId ?? "—";
      byCam.set(name, (byCam.get(name) ?? 0) + 1);
    }
    return Array.from(byCam, ([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  })();

  const lead = problems[0] ?? null;
  const rest = problems.slice(1, ATTENTION_LIMIT);
  const leadEvent = lead?.event ?? null;
  const leadTitle = lead ? rowTitle(lead) : "";
  const total = camRows.length;
  const STATUS_TILES: { k: CamState; bar: string; ink: string }[] = [
    { k: "on", bar: "bg-good", ink: "text-good-ink" },
    { k: "warn", bar: "bg-warn", ink: "text-gold-ink" },
    { k: "crit", bar: "bg-crit", ink: "text-crit-ink" },
    { k: "off", bar: "bg-off", ink: "text-ink-2" },
  ];

  return (
    <>
      <PageHeader
        eyebrow={
          <span suppressHydrationWarning>
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </span>
        }
        title="Overview"
        subtitle={`${problems.length} ${problems.length === 1 ? "item needs" : "items need"} attention${
          camRows.length > 0 && isToday ? ` · ${online} of ${camRows.length} cameras reporting` : ""
        } · open 08:00–17:00`}
        date={date}
      >
        <a href="#attention" className={`${BTN_SECONDARY} lg:hidden`}>
          Check attention ↓
        </a>
        <CsvLink path="/api/v1/exports/summary.csv" params={{ ...day, bucket: "hour" }} />
      </PageHeader>

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,374px)]">
        {/* ── Left: needs action and today's events ── */}
        <div className="flex min-w-0 flex-col gap-5">
          <section id="attention" aria-label="Needs attention" className={`${GLASS_SURFACE} flex min-w-0 scroll-mt-6 flex-col gap-4 rounded-3xl p-[18px] sm:p-[22px]`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold tracking-[-0.01em] text-ink">
                {filter ? `${STATE[filter].label} cameras` : "Needs attention"}{" "}
                <span className="text-sm font-bold text-muted">{listRows.length}</span>
              </h2>
              <Link href={withDate("/events")} className="inline-flex items-center gap-1 text-sm font-extrabold text-accent hover:underline">
                All events
              </Link>
            </div>

            {recentEventsQuery.isLoading || camerasQuery.isLoading ? (
              <p className="py-6 text-sm text-muted">Loading…</p>
            ) : listRows.length === 0 ? (
              <p className="py-6 text-sm text-muted">
                {filter ? "No cameras with this status." : `No warning or critical events${isToday ? " and every camera is reporting" : ` on ${date}`}.`}
              </p>
            ) : (
              <>
                {/* The most urgent item, large, with its snapshot */}
                {!filter && lead && (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,312px)_minmax(0,1fr)]">
                    <button
                      type="button"
                      onClick={() => setSelectedId(lead.camera.id)}
                      className={`relative aspect-[16/10] w-full cursor-pointer overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#34314f_0%,#1b1a2e_100%)] text-left ${
                        lead.state === "crit" ? "shadow-[0_0_0_3px_#d92d20]" : lead.state === "warn" ? "shadow-[0_0_0_3px_#f5a524]" : ""
                      }`}
                    >
                      {leadEvent?.snapshotUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a session-protected JPEG from the API
                        <img src={leadEvent.snapshotUrl} alt={`Snapshot ${lead.camera.name}`} className="absolute inset-0 size-full object-cover" />
                      ) : (
                        <span
                          aria-hidden
                          className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.05)_0_1px,transparent_1px_44px),repeating-linear-gradient(0deg,rgba(255,255,255,0.05)_0_1px,transparent_1px_44px)]"
                        />
                      )}
                      {isToday && lead.status && (
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-[3px] text-[11px] font-extrabold text-white">
                          <span className="size-1.5 rounded-full bg-[#3dd68c]" /> Live
                        </span>
                      )}
                      <span className="absolute top-2.5 right-2.5">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${STATE[lead.state].chip}`}>
                          <span className={`size-[7px] rounded-full ${STATE[lead.state].dot}`} />
                          {STATE[lead.state].label}
                        </span>
                      </span>
                      <span className="absolute inset-x-0 bottom-0 flex flex-col bg-[linear-gradient(180deg,transparent,rgba(0,0,0,0.6))] px-3 pt-[18px] pb-2.5 text-white">
                        <span className="text-sm font-extrabold">{lead.camera.name}</span>
                        <span className="text-xs text-[#d7dae0]">{rowMeta(lead)}</span>
                      </span>
                    </button>
                    <div className="flex min-w-0 flex-col items-start gap-3">
                      {leadEvent ? <SeverityBadge severity={leadEvent.severity} /> : <Badge tone={lead.state === "off" ? "off" : "warn"}>{STATE[lead.state].label}</Badge>}
                      <h3 className="text-2xl leading-tight font-extrabold tracking-[-0.02em] text-ink">{leadTitle}</h3>
                      <p className="text-[15px] leading-normal text-ink-2">
                        {leadEvent
                          ? `${lead.camera.name}, ${fmtLocalTime(leadEvent.time).slice(0, 5)} ${siteZoneLabel()}.`
                          : lead.state === "off"
                            ? `${lead.camera.name} has stopped sending frames.`
                            : `${lead.camera.name} is running below its normal rate.`}
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link href={`/live?cam=${encodeURIComponent(lead.camera.id)}`} className={BTN_PRIMARY}>
                          <Video aria-hidden className="size-[18px]" /> Open camera
                        </Link>
                        {leadEvent && (
                          <>
                            <button type="button" disabled title="Marking events is coming soon" className={BTN_SECONDARY}>
                              <CheckCircle2 aria-hidden className="size-[18px]" /> Mark resolved
                            </button>
                            <button type="button" disabled title="Marking events is coming soon" className="min-h-11 cursor-not-allowed px-2.5 text-sm font-extrabold text-ink-2 opacity-60">
                              False alarm
                            </button>
                          </>
                        )}
                      </div>
                      {leadEvent && <span className="text-xs font-semibold text-muted">Resolve and false alarm are coming soon.</span>}
                    </div>
                  </div>
                )}

                <ul className={!filter && lead ? "border-t border-ink/[0.08] pt-1" : ""}>
                  {(filter ? listRows : rest).map((r) => {
                    const sel = selected?.camera.id === r.camera.id;
                    return (
                      <li key={r.camera.id} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${sel ? "bg-accent/[0.06]" : ""}`}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(r.camera.id)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                        >
                          <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-extrabold text-white ${STATE[r.state].dot}`}>
                            {numberOf.get(r.camera.id) ?? ""}
                          </span>
                          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5">
                            <span className="truncate text-[15px] font-extrabold text-ink">{rowTitle(r)}</span>
                            <span className="truncate text-[13px] text-muted">{rowMeta(r)}</span>
                          </span>
                        </button>
                        {r.event ? <SeverityBadge severity={r.event.severity} /> : <Badge tone={r.state === "off" ? "off" : r.state === "on" ? "good" : "warn"}>{STATE[r.state].label}</Badge>}
                        <Link href={`/live?cam=${encodeURIComponent(r.camera.id)}`} className="shrink-0 text-sm font-extrabold text-accent hover:underline">
                          View
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          <Card
            title={isToday ? "Today's events" : `Events on ${date}`}
            actions={
              <Link href={withDate("/events")} className="text-sm font-extrabold text-accent hover:underline">
                Open full list
              </Link>
            }
          >
            <Table
              head={["Time", "Event", "Camera", "Evidence", "Status"]}
              align={["left", "left", "left", "left", "right"]}
              rows={recentEvents.slice(0, 5).map((e) => [
                <span key="t" className="tabular-nums">{fmtLocalTime(e.time).slice(0, 5)}</span>,
                <span key="type" className="font-extrabold text-ink">{sentence(typeLabel(e.type))}</span>,
                e.cameraName ?? e.cameraId ?? "—",
                <EvidenceButton
                  key="ev"
                  snapshotUrl={e.snapshotUrl}
                  clipUrl={e.clipUrl}
                  eventId={e.id}
                  evidence={e.evidence}
                  title={`${e.cameraName ?? e.cameraId ?? "CCTV"} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`}
                />,
                <SeverityBadge key="sev" severity={e.severity} />,
              ])}
              empty={recentEventsQuery.isLoading ? "Loading events…" : `No events recorded on ${date}.`}
            />
            <div className="mt-3 flex flex-wrap justify-between gap-x-3 border-t border-ink/[0.08] pt-3 text-[13px] text-ink-2">
              <span>{alertsQuery.isLoading ? "…" : fmtNum(metrics.totalEvents)} events in total</span>
              <span className="font-bold text-crit-ink">{fmtNum(metrics.criticalAlerts)} critical</span>
              <span className="font-bold text-gold-ink">{fmtNum(metrics.warningAlerts)} warning</span>
            </div>
          </Card>
        </div>

        {/* ── Right: camera status, the four areas, setup banner ── */}
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label="Camera status" className={`${GLASS_SURFACE} flex flex-col gap-3.5 rounded-3xl p-[22px]`}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-xl font-extrabold tracking-[-0.01em] text-ink">Camera status</h2>
              {me && roleAtLeast(me.role as Role, "MANAGER") && (
                <Link href="/config/cameras" className="text-sm font-extrabold text-accent hover:underline">
                  Manage
                </Link>
              )}
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[40px] leading-none font-extrabold tracking-[-0.03em] text-ink tabular-nums">{camerasQuery.isLoading ? "…" : online}</span>
              <span className="text-2xl font-extrabold text-muted">/{total}</span>
              <span className="ml-1 text-[15px] text-ink-2">cameras reporting</span>
            </div>
            {total > 0 && (
              <div aria-hidden className="flex h-2 gap-1">
                {STATUS_TILES.map(({ k, bar }) => (counts[k] ? <span key={k} className={`rounded-full ${bar}`} style={{ flex: counts[k] }} /> : null))}
              </div>
            )}
            <div role="group" aria-label="Filter by camera status" className="grid grid-cols-4 gap-2">
              {STATUS_TILES.map(({ k, ink }) => {
                const on = filter === k;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilter(on ? null : k)}
                    className={`flex cursor-pointer flex-col items-center gap-0.5 rounded-[14px] border px-1 py-2.5 transition-colors ${
                      on ? "border-accent bg-violet-50" : "border-ink/[0.06] bg-white/70 hover:bg-white"
                    }`}
                  >
                    <span className="text-xl font-extrabold text-ink tabular-nums">{camerasQuery.isLoading ? "…" : counts[k]}</span>
                    <span className={`text-xs font-bold ${ink}`}>{STATE[k].label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-3.5 min-[420px]:grid-cols-2">
            {areas.map((a) => (
              <Link
                key={a.label}
                href={a.href}
                className={`${GLASS_SURFACE} flex min-w-0 flex-col gap-2.5 rounded-[20px] px-[18px] py-4 transition-transform hover:-translate-y-0.5`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="grid size-[38px] shrink-0 place-items-center rounded-xl bg-violet-100 text-accent">
                    <a.Icon aria-hidden className="size-[18px]" />
                  </span>
                  <span className="text-sm font-bold text-ink-2">{a.label}</span>
                </span>
                <span className="flex flex-wrap items-baseline gap-1.5">
                  <span className="text-[28px] leading-tight font-extrabold tracking-[-0.02em] text-ink tabular-nums">{a.loading ? "…" : a.value}</span>
                  <span className="text-[13px] text-muted">{a.unit}</span>
                </span>
                <span className={`text-xs font-bold ${a.noteCls}`}>{a.note}</span>
              </Link>
            ))}
          </div>

          {/* Setup banner: cameras the map has no spot for yet. Placing them from here is on the roadmap. */}
          {allUnplaced.length > 0 && (
            <section aria-label="Cameras not on the map" className="hero-band flex flex-col gap-3 overflow-hidden rounded-3xl p-[22px] text-white shadow-[0_16px_40px_rgba(74,56,150,0.25)]">
              <span className="text-xl leading-tight font-extrabold">
                {allUnplaced.length} {allUnplaced.length === 1 ? "camera isn't" : "cameras aren't"} on the map yet
              </span>
              <span className="text-sm leading-normal text-violet-100">Place them so their pins show up when something happens: {allUnplaced.map((c) => c.name).join(", ")}.</span>
              <button
                type="button"
                disabled
                title="Placing cameras on the map is coming soon"
                className="inline-flex min-h-10 cursor-not-allowed items-center gap-2 self-start rounded-xl bg-white px-4 text-sm font-extrabold text-violet-800 opacity-85"
              >
                Place cameras
                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold">Soon</span>
              </button>
            </section>
          )}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        {/* Site map with the cameras */}
        <section aria-label="Camera map" className={`${GLASS_SURFACE} flex min-w-0 flex-col gap-3.5 overflow-hidden rounded-3xl p-[18px] sm:p-[22px]`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold tracking-[-0.01em] text-ink">Camera map</h2>
            <div className="flex flex-wrap gap-3 text-xs font-semibold text-ink-2">
              {(["on", "warn", "crit", "off"] as CamState[]).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span aria-hidden className={`size-2.5 rounded-full ${STATE[k].dot}`} />
                  {STATE[k].label}
                </span>
              ))}
            </div>
          </div>
          <div className="relative h-[380px] overflow-hidden rounded-[18px] bg-[#eef0f7] sm:h-[520px] xl:h-auto xl:min-h-[520px] xl:flex-1">
            <div ref={mapRef} className="absolute inset-0 overflow-auto overscroll-x-contain [scrollbar-width:thin]">
              <div className="relative mx-auto h-full" style={{ height: `${zoom * 100}%`, aspectRatio: "1280 / 1804" }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static site map, shown as a faded base layer */}
                <img
                  src="/taman_safari_map.webp"
                  alt="Site map"
                  className="absolute inset-0 size-full object-contain opacity-55 saturate-[.7]"
                  draggable={false}
                />
                {placed.map(({ camera: c, point }) => {
                  const r = rowById.get(c.id)!;
                  const n = numberOf.get(c.id);
                  const sel = selected?.camera.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      aria-label={`${c.name}: ${STATE[r.state].label}`}
                      aria-pressed={sel}
                      className={`absolute grid -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-xs font-extrabold text-white ${
                        STATE[r.state].dot
                      } ${n ? "size-[30px]" : "size-4"} ${
                        sel
                          ? "z-20 shadow-[0_0_0_4px_#fff,0_0_0_7px_rgba(27,26,46,0.35),0_4px_12px_rgba(0,0,0,0.3)]"
                          : "z-10 shadow-[0_0_0_2.5px_#fff,0_2px_8px_rgba(0,0,0,0.28)]"
                      }`}
                      style={{ left: `${point.x}%`, top: `${point.y}%` }}
                    >
                      {n ?? ""}
                      {n && (
                        <span className="pointer-events-none absolute top-1/2 left-[38px] hidden -translate-y-1/2 rounded-md bg-white/95 px-2 py-0.5 text-xs font-bold whitespace-nowrap text-ink shadow-sm sm:block">
                          {c.name}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {selected && (
              <div className="absolute bottom-3 left-3 z-30 hidden w-[300px] overflow-hidden rounded-[16px] bg-surface shadow-[0_12px_32px_rgba(27,26,46,0.18)] xl:block">
                <SelectedCard row={selected} label={STATE[selected.state]} title={rowTitle(selected)} date={date} />
              </div>
            )}

            <div className="absolute right-3 bottom-3 z-30 flex flex-col gap-1.5">
              <button type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.5))} className={MAP_BTN}>
                <Plus aria-hidden className="size-4" />
              </button>
              <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))} className={MAP_BTN}>
                <Minus aria-hidden className="size-4" />
              </button>
              <button type="button" aria-label="Fit map to screen" disabled={zoom === 1} onClick={() => setZoom(1)} className={MAP_BTN}>
                <Maximize2 aria-hidden className="size-4" />
              </button>
            </div>
          </div>
          {/* Below xl the selected camera sits under the map instead of over it */}
          {selected && (
            <div className="overflow-hidden rounded-[16px] border border-ink/[0.06] bg-white/80 xl:hidden">
              <SelectedCard row={selected} label={STATE[selected.state]} title={rowTitle(selected)} date={date} />
            </div>
          )}
          {unplaced.length > 0 && <p className="text-xs text-muted">Not on the map yet: {unplaced.map((c) => c.name).join(", ")}</p>}
        </section>

        <Card
          title="Events per hour"
          subtitle={hourly.peak ? `Busiest hour: ${hourly.peak.hour}:00 (${fmtNum(hourly.peak.total)} events)` : "No events yet"}
        >
          <HourlyBars
            data={hourly.rows}
            series={[
              { key: "critical", label: "Critical", color: "#d92d20" },
              { key: "warning", label: "Warning", color: "#f5a524" },
              { key: "info", label: "Info", color: "#93b4f5" },
            ]}
          />

          {/* Today in numbers: the totals behind the chart */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {[
              { label: "Total events", value: metrics.totalEvents, cls: "text-ink" },
              { label: "Critical", value: metrics.criticalAlerts, cls: "text-crit-ink" },
              { label: "Warning", value: metrics.warningAlerts, cls: "text-gold-ink" },
              {
                label: "Info",
                value: Math.max(0, metrics.totalEvents - metrics.criticalAlerts - metrics.warningAlerts),
                cls: "text-[#1d4fb8]",
              },
            ].map((s) => (
              <div key={s.label} className="flex flex-col gap-0.5 rounded-2xl border border-ink/[0.06] bg-white/80 px-3.5 py-3">
                <span className="text-[13px] font-bold text-ink-2">{s.label}</span>
                <span className={`text-2xl font-extrabold tabular-nums ${s.cls}`}>{alertsQuery.isLoading ? "…" : fmtNum(s.value)}</span>
              </div>
            ))}
          </div>

          {/* Cameras that raised the most of the latest events */}
          <div className="mt-4 flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-extrabold text-ink">Most active cameras</h3>
              <span className="text-xs text-muted">latest {recentEvents.length} events</span>
            </div>
            {topCameras.length === 0 ? (
              <p className="py-2 text-sm text-muted">{recentEventsQuery.isLoading ? "Loading…" : "No events yet."}</p>
            ) : (
              <ul>
                {topCameras.map((c) => (
                  <li key={c.name} className="flex items-center gap-3 border-t border-ink/[0.08] py-2.5 first:border-t-0">
                    <span className="min-w-0 flex-1 truncate text-sm font-extrabold text-ink">{c.name}</span>
                    <span className="h-1.5 w-24 overflow-hidden rounded-full bg-ink/[0.08]">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${(c.count / topCameras[0].count) * 100}%` }} />
                    </span>
                    <span className="w-16 text-right text-[13px] text-ink-2 tabular-nums">
                      {c.count} {c.count === 1 ? "event" : "events"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {me && roleAtLeast(me.role as Role, "MANAGER") && (
        <ManagementPanel cameras={camerasQuery.data ?? []} liveStatus={liveStatus} day={day} isToday={isToday} />
      )}
    </>
  );
}

const RESOLVE_BTN =
  "inline-flex h-9 flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-bold text-muted";

const MAP_BTN =
  "grid size-11 cursor-pointer place-items-center rounded-full border border-line bg-surface text-ink shadow-sm hover:bg-surface-2 disabled:cursor-default disabled:opacity-40";

function SelectedCard({
  row,
  label,
  title,
  date,
}: {
  row: { camera: { id: string; name: string }; status: CameraStatus | null | undefined; event: EventRowDto | null; state: string };
  label: { label: string; chip: string };
  title: string;
  date: string;
}) {
  const e = row.event;
  const evTitle = e ? `${row.camera.name} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}` : "";
  return (
    <div className="flex flex-col">
      {e?.snapshotUrl && (
        <div className="relative hidden aspect-video bg-[#1b1a2e] xl:block">
          {/* eslint-disable-next-line @next/next/no-img-element -- a session-protected JPEG from the API */}
          <img src={e.snapshotUrl} alt={`Snapshot ${evTitle}`} loading="lazy" className="size-full object-cover" />
        </div>
      )}
      <div className="flex flex-col gap-2.5 px-3.5 py-3">
        <div className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[15px] font-extrabold text-ink">{row.camera.name}</span>
            <span className="truncate text-xs text-muted">
              {title}
              {e ? ` · ${fmtLocalTime(e.time).slice(0, 5)}` : row.status ? ` · ${row.status.fps.toFixed(1)} fps` : ""}
            </span>
          </span>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${label.chip}`}>{label.label}</span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/live?cam=${encodeURIComponent(row.camera.id)}`}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-accent px-3 text-[13px] font-extrabold text-white hover:bg-accent-hover"
          >
            <Video aria-hidden className="size-4" /> Open camera
          </Link>
          {e && <EvidenceButton snapshotUrl={e.snapshotUrl} clipUrl={e.clipUrl} eventId={e.id} evidence={e.evidence} title={evTitle} />}
        </div>
        {/* Resolving an event is on the roadmap: shown, but not usable yet. */}
        {e && (
          <div className="flex items-center gap-2" title="Marking events is coming soon">
            <button type="button" disabled className={RESOLVE_BTN}>
              <CheckCircle2 aria-hidden className="size-3.5" /> Mark resolved
            </button>
            <button type="button" disabled className={RESOLVE_BTN}>
              <XCircle aria-hidden className="size-3.5" /> False alarm
            </button>
          </div>
        )}
        {e && <span className="text-[11px] font-semibold text-muted">Resolve and false alarm are coming soon.</span>}
      </div>
    </div>
  );
}
