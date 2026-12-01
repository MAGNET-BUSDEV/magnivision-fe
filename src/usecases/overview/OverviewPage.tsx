"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Car, Maximize2, Minus, Plus, Store, Ticket, Utensils, Video } from "lucide-react";
import {
  useReportsEventStats,
  useReportsIntervalStats,
  useReportsMetricSeries,
} from "@/api/generated/reports/reports";
import { useEventsList } from "@/api/generated/events/events";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import type { EventRowDto } from "@/api/generated/zooVisionAPI.schemas";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast, type Role } from "@/auth/roles";
import { ManagementPanel } from "./ManagementPanel";
import { useStatus } from "@/live";
import type { CameraStatus } from "@/contract/web";
import { placeCameras } from "./camera-map";
import { Card, Table, SeverityBadge } from "@/components/ui";
import { DatePicker, HourlyBars } from "@/components/client";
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
  if (h < 11) return "Selamat pagi";
  if (h < 15) return "Selamat siang";
  if (h < 18) return "Selamat sore";
  return "Selamat malam";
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

  // Butuh perhatian: warning/critical events of the day (critical first), then cameras not reporting (today only).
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
  // Start zoomed in on the park's main road (where the cameras are); "Paskan" shows the whole map.
  const [zoom, setZoom] = useState(1.5);
  const mapRef = useRef<HTMLDivElement>(null);

  const shown = filter ? camRows.filter((r) => r.state === filter) : camRows;
  const { placed, unplaced } = placeCameras(shown.map((r) => r.camera));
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
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recentre on zoom (and first data) only, not on every pin update
  }, [zoom, placed.length]);
  const selected = (selectedId && rowById.get(selectedId)) || problems[0] || null;
  const listRows = filter ? shown.filter((r) => r.state !== "on" || filter === "on") : problems;
  const online = camRows.filter((r) => r.status).length;
  const firstName = me?.name?.split(/\s+/)[0];

  const STATE: Record<CamState, { label: string; dot: string; chip: string }> = {
    crit: { label: "Kritis", dot: "bg-crit", chip: "bg-crit-bg text-crit-ink" },
    warn: { label: "Warning", dot: "bg-warn", chip: "bg-warn-bg text-gold-ink" },
    off: { label: "Offline", dot: "bg-off", chip: "bg-off-bg text-[#4b5550]" },
    on: { label: "Online", dot: "bg-good", chip: "bg-good-bg text-good" },
  };
  const rowTitle = (r: (typeof camRows)[number]) =>
    r.event ? sentence(typeLabel(r.event.type)) : r.state === "off" ? "Kamera tidak melapor" : r.state === "warn" ? "Kamera terjeda" : "Normal";
  const rowMeta = (r: (typeof camRows)[number]) =>
    r.event ? `${r.camera.name} · ${fmtLocalTime(r.event.time).slice(0, 5)}` : r.status ? `${r.camera.name} · ${r.status.fps.toFixed(1)} fps` : r.camera.name;

  const areas = [
    {
      href: withDate("/vehicles"),
      label: "Gerbang kendaraan",
      Icon: Car,
      value: fmtNum(metrics.vehicleEntries),
      unit: "masuk",
      note: `Keluar ${fmtNum(metrics.vehicleExits)} · selisih ${fmtNum(metrics.vehicleEntries - metrics.vehicleExits)}`,
      loading: crossingsQuery.isLoading,
      tone: "good" as const,
    },
    {
      href: withDate("/cashier"),
      label: "Loket kasir",
      Icon: Store,
      value: `${metrics.unattendedMinutes}`,
      unit: "menit kosong",
      note: "Total waktu loket tanpa kasir",
      loading: unattendedQuery.isLoading,
      tone: metrics.unattendedMinutes > 0 ? ("crit" as const) : ("good" as const),
    },
    {
      href: withDate("/restaurant"),
      label: "Restoran",
      Icon: Utensils,
      value: `${metrics.peakOccupancy}`,
      unit: "tamu (puncak)",
      note:
        metrics.peakTime !== "—"
          ? `Pukul ${metrics.peakTime} · ${fmtNum(metrics.seatedTables)} meja${
              metrics.avgStayMinutes > 0 ? ` · rata-rata ${metrics.avgStayMinutes} mnt` : ""
            }`
          : "Belum ada kunjungan",
      loading: occupancyQuery.isLoading,
      tone: "warn" as const,
    },
    {
      href: withDate("/rides"),
      label: "Wahana kuda",
      Icon: Ticket,
      value: fmtNum(metrics.horseDepartures),
      unit: "berangkat",
      note: `Kembali ${fmtNum(metrics.horseReturns)} · di lintasan ${fmtNum(metrics.horseDepartures - metrics.horseReturns)}`,
      loading: crossingsQuery.isLoading,
      tone: "good" as const,
    },
  ];
  const TONE_DOT = { good: "bg-good", warn: "bg-warn", crit: "bg-crit" };
  const btnHero =
    "inline-flex h-10 items-center rounded-full border border-white/35 bg-white/10 px-4 text-[13px] font-extrabold text-white hover:bg-white/20";

  return (
    <>
      {/* Header band: greeting, the day's summary and the actions */}
      <section aria-label="Ringkasan hari ini" className="hero-band relative mb-4 overflow-hidden rounded-[20px] px-5 pt-5 pb-9 text-white sm:rounded-[22px] sm:px-6 sm:pt-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[13px] font-bold text-[#cfe0d8]">
              {isToday ? "Hari ini" : `Tanggal ${date}`} · taman buka 08.00–17.00
            </span>
            <h1 className="text-[26px] leading-tight font-black tracking-tight sm:text-[32px]" suppressHydrationWarning>
              {greeting()}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            <span className="text-sm text-[#e9f4eb]">
              <span className="font-extrabold text-lime">{problems.length} hal</span> butuh perhatian
              {camRows.length > 0 && isToday && ` · ${online} dari ${camRows.length} kamera melapor`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href="#perhatian" className={`${btnHero} lg:hidden`}>
              Cek perhatian ↓
            </a>
            <CsvLink path="/api/v1/exports/summary.csv" params={{ ...day, bucket: "hour" }} />
            <Suspense fallback={null}>
              <DatePicker date={date} today={today} />
            </Suspense>
          </div>
        </div>
      </section>

      {/* Status filter: narrows both the map and the list */}
      <div role="group" aria-label="Filter status kamera" className="mb-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {(["crit", "warn", "off", "on"] as CamState[]).map((k) => {
          const on = filter === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(on ? null : k)}
              className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-colors ${
                on ? "border-forest bg-forest text-white" : "border-line bg-surface text-ink-2 hover:bg-surface-2"
              }`}
            >
              <span aria-hidden className={`size-2.5 rounded-full ${STATE[k].dot}`} />
              {STATE[k].label}
              <span className={`font-extrabold ${on ? "text-white" : "text-ink"}`}>{camerasQuery.isLoading ? "…" : counts[k]}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        {/* Park map with the cameras */}
        <section aria-label="Peta kamera" className="flex min-w-0 flex-col overflow-hidden rounded-[20px] border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-3 sm:px-[18px]">
            <h2 className="text-[17px] font-black text-ink">Peta kamera</h2>
            <div className="flex flex-wrap gap-3 text-xs font-semibold text-ink-2">
              {(["on", "warn", "crit", "off"] as CamState[]).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span aria-hidden className={`size-2.5 rounded-full ${STATE[k].dot}`} />
                  {STATE[k].label}
                </span>
              ))}
            </div>
          </div>
          <div className="relative h-[380px] bg-[#eaf0eb] sm:h-[520px] xl:h-[620px]">
            <div ref={mapRef} className="absolute inset-0 overflow-auto [scrollbar-width:thin]">
              <div className="relative mx-auto h-full" style={{ height: `${zoom * 100}%`, aspectRatio: "1280 / 1804" }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static park map, shown as a faded base layer */}
                <img
                  src="/taman_safari_map.webp"
                  alt="Peta Taman Safari Bogor"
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
                          ? "z-20 shadow-[0_0_0_4px_#fff,0_0_0_7px_rgba(0,68,34,0.35),0_4px_12px_rgba(0,0,0,0.3)]"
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
              <div className="absolute bottom-3 left-3 z-30 hidden w-[300px] overflow-hidden rounded-[14px] bg-surface shadow-[0_12px_32px_rgba(0,52,26,0.22)] xl:block">
                <SelectedCard row={selected} label={STATE[selected.state]} title={rowTitle(selected)} date={date} />
              </div>
            )}

            <div className="absolute right-3 bottom-3 z-30 flex flex-col gap-1.5">
              <button type="button" aria-label="Perbesar peta" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.5))} className={MAP_BTN}>
                <Plus aria-hidden className="size-4" />
              </button>
              <button type="button" aria-label="Perkecil peta" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))} className={MAP_BTN}>
                <Minus aria-hidden className="size-4" />
              </button>
              <button type="button" aria-label="Paskan peta ke layar" disabled={zoom === 1} onClick={() => setZoom(1)} className={MAP_BTN}>
                <Maximize2 aria-hidden className="size-4" />
              </button>
            </div>
          </div>
          {/* Below xl the selected camera sits under the map instead of over it */}
          {selected && (
            <div className="border-t border-line-soft xl:hidden">
              <SelectedCard row={selected} label={STATE[selected.state]} title={rowTitle(selected)} date={date} />
            </div>
          )}
          {unplaced.length > 0 && (
            <p className="border-t border-line-soft px-4 py-2.5 text-xs text-muted sm:px-[18px]">
              Belum ditempatkan di peta: {unplaced.map((c) => c.name).join(", ")}
            </p>
          )}
        </section>

        {/* Butuh perhatian: numbered like the pins, most urgent first */}
        <section id="perhatian" aria-label="Butuh perhatian" className="flex min-w-0 scroll-mt-20 flex-col overflow-hidden rounded-[20px] border border-line bg-surface">
          <div className="flex items-center justify-between gap-2 px-4 py-3.5">
            <h2 className="text-[17px] font-black text-ink">
              {filter ? `Kamera ${STATE[filter].label.toLowerCase()}` : "Butuh perhatian"}{" "}
              <span className="text-[13px] font-bold text-muted">{listRows.length}</span>
            </h2>
            <Link href={withDate("/events")} className="inline-flex items-center gap-1 text-[13px] font-bold text-forest hover:underline">
              Semua kejadian <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          </div>
          {recentEventsQuery.isLoading || camerasQuery.isLoading ? (
            <p className="px-4 pb-6 text-sm text-muted">Memuat…</p>
          ) : listRows.length === 0 ? (
            <p className="px-4 pb-6 text-sm text-muted">
              {filter ? "Tidak ada kamera dengan status ini." : `Tidak ada kejadian warning atau kritis${isToday ? " dan semua kamera melapor" : ` pada ${date}`}.`}
            </p>
          ) : (
            <ul className="max-h-[560px] overflow-y-auto">
              {listRows.map((r) => {
                const n = numberOf.get(r.camera.id);
                const sel = selected?.camera.id === r.camera.id;
                return (
                  <li key={r.camera.id} className={`flex items-center gap-3 border-t border-line-soft px-4 py-3 ${sel ? "bg-surface-2 shadow-[inset_3px_0_0_var(--forest)]" : ""}`}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(r.camera.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                    >
                      <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white ${STATE[r.state].dot}`}>
                        {n ?? ""}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-bold text-ink">{rowTitle(r)}</span>
                        <span className="truncate text-xs text-muted">{rowMeta(r)}</span>
                      </span>
                    </button>
                    {r.event ? <SeverityBadge severity={r.event.severity} /> : <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${STATE[r.state].chip}`}>{STATE[r.state].label}</span>}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-auto flex flex-col gap-1.5 border-t border-line-soft px-4 py-3">
            <span className="text-[13px] font-extrabold text-ink">Kejadian {isToday ? "hari ini" : date}</span>
            <Link href={withDate("/events")} className="flex flex-wrap justify-between gap-x-3 text-[13px] text-ink-2 hover:underline">
              <span>{alertsQuery.isLoading ? "…" : fmtNum(metrics.totalEvents)} total</span>
              <span className="font-bold text-crit-ink">{fmtNum(metrics.criticalAlerts)} kritis</span>
              <span className="font-bold text-gold-ink">{fmtNum(metrics.warningAlerts)} warning</span>
            </Link>
          </div>
        </section>
      </div>

      {/* Area operasional */}
      <section aria-label="Area operasional" className="mb-5">
        <h2 className="mb-2.5 text-[17px] font-black text-ink">Area operasional</h2>
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
          {areas.map((a) => (
            <Link
              key={a.label}
              href={a.href}
              className="flex flex-col gap-1 rounded-[18px] border border-line bg-surface p-4 transition-transform hover:-translate-y-0.5"
            >
              <span className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-bold text-ink-2">
                  <a.Icon aria-hidden className="size-4 text-forest" />
                  {a.label}
                </span>
                <span aria-hidden className={`size-2 rounded-full ${TONE_DOT[a.tone]}`} />
              </span>
              <span className="flex items-baseline gap-1.5">
                <span className="text-[26px] font-extrabold tracking-tight text-ink tabular-nums">{a.loading ? "…" : a.value}</span>
                <span className="text-xs text-muted">{a.unit}</span>
              </span>
              <span className="text-xs font-semibold text-muted">{a.note}</span>
            </Link>
          ))}
        </div>
      </section>

      {me && roleAtLeast(me.role as Role, "MANAGER") && (
        <ManagementPanel cameras={camerasQuery.data ?? []} liveStatus={liveStatus} day={day} isToday={isToday} />
      )}

      <div className="mb-5">
        <Card
          title="Kejadian per jam"
          subtitle={hourly.peak ? `Jam tersibuk: ${hourly.peak.hour}.00 (${fmtNum(hourly.peak.total)} kejadian)` : "Belum ada kejadian"}
        >
          <HourlyBars
            data={hourly.rows}
            series={[
              { key: "critical", label: "Kritis", color: "#c62d22" },
              { key: "warning", label: "Warning", color: "#faa61a" },
              { key: "info", label: "Info", color: "#8dc440" },
            ]}
          />
        </Card>
      </div>

      {/* Latest events with evidence (all severities) */}
      <Card
        title="Kejadian terbaru"
        subtitle="20 deteksi terakhir dengan bukti foto dan klip"
        actions={
          <Link href={withDate("/events")} className="text-[13px] font-bold text-forest hover:underline">
            Semua kejadian →
          </Link>
        }
      >
        <Table
          head={["Waktu", "Tipe kejadian", "Tingkat", "Kamera", "Bukti"]}
          rows={recentEvents.map((e) => [
            <span key="t" className="font-mono text-xs">{fmtLocalTime(e.time)}</span>,
            <span key="type" className="font-bold capitalize text-ink">
              {typeLabel(e.type)}
            </span>,
            <SeverityBadge key="sev" severity={e.severity} />,
            e.cameraName ?? e.cameraId ?? "—",
            <EvidenceButton
              key="ev"
              snapshotUrl={e.snapshotUrl}
              clipUrl={e.clipUrl}
              eventId={e.id}
              evidence={e.evidence}
              title={`${e.cameraName ?? e.cameraId ?? "CCTV"} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`}
            />,
          ])}
          empty={recentEventsQuery.isLoading ? "Memuat kejadian…" : `Tidak ada kejadian tercatat pada tanggal ${date}.`}
        />
      </Card>
    </>
  );
}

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
        <div className="relative hidden aspect-video bg-[#13211a] xl:block">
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
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-forest px-3 text-[13px] font-extrabold text-white hover:bg-accent-hover"
          >
            <Video aria-hidden className="size-4" /> Buka kamera
          </Link>
          {e && <EvidenceButton snapshotUrl={e.snapshotUrl} clipUrl={e.clipUrl} eventId={e.id} evidence={e.evidence} title={evTitle} />}
        </div>
      </div>
    </div>
  );
}
