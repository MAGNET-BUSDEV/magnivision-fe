"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Utensils, Users, Clock, AlertTriangle, ShieldAlert, Sparkles } from "lucide-react";
import {
  useReportsEventStats,
  useReportsIntervalStats,
  useReportsMetricSeries,
} from "@/api/generated/reports/reports";
import { useEventsList } from "@/api/generated/events/events";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { useStatus } from "@/live";
import {
  PageHeader,
  Card,
  Table,
  Tile,
  Tiles,
  SeverityBadge,
  Badge,
  Mono,
} from "@/components/ui";
import { OccupancyChart, ReportsTabs } from "@/components/client";
import { CsvLink } from "@/components/CsvLink";
import { EvidenceButton } from "@/components/EvidenceButton";
import { LivePausedBadge } from "@/components/LivePausedBadge";
import { AreaNow, AreaSection } from "@/components/area";
import { fmtLocalTime, localDayRange, siteZoneLabel } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { fmtNum } from "@/lib/util";
import { runsAnyOf, readUseCaseLive } from "@/lib/camera-usecases";

const WARNING_CAPACITY = 60;
const MAX_CAPACITY = 80;
const LIST_LIMIT = 200;

export function RestaurantPage({ date: picked }: { date?: string }) {
  const today = useToday();
  const date = picked ?? today;
  const isToday = date === today;
  const day = localDayRange(date);

  // 5m Occupancy metric curve
  const occupancyQuery = useReportsMetricSeries({
    ...day,
    bucket: "5m",
    name: "occupancy",
    agg: "max",
  });

  // Busy minutes (above warning capacity)
  const busyMinutesQuery = useReportsMetricSeries({
    ...day,
    bucket: "hour",
    name: "occupancy",
    above: WARNING_CAPACITY,
  });

  // Capacity alerts by level
  const capacityAlertsQuery = useReportsEventStats({
    ...day,
    bucket: "day",
    types: "capacity_alert",
    groupBy: "data.level",
  });

  // Table session intervals (seated count and avg stay)
  const tableSessionQuery = useReportsIntervalStats({
    ...day,
    bucket: "day",
    kind: "table_session",
  });

  // Events list
  const listQuery = useEventsList({
    ...day,
    types: "capacity_alert",
    limit: LIST_LIMIT,
  });

  const camerasQuery = useCamerasList();
  const { cameras: liveStatus, paused } = useStatus();

  // Find restaurant cameras
  const restaurantCameras = useMemo(() => {
    return (camerasQuery.data ?? []).filter((c) => runsAnyOf(c, ["restaurant_counter", "restaurant_table"]));
  }, [camerasQuery.data]);

  // Format occupancy chart data
  const chartData = useMemo(() => {
    const rows = occupancyQuery.data?.rows ?? [];
    return rows.map((r) => ({
      time: fmtLocalTime(r.bucketStart),
      occupancy: r.value ?? 0,
    }));
  }, [occupancyQuery.data]);

  // Calculate totals
  const totals = useMemo(() => {
    let peakGuests = 0;
    let peakTime = "—";
    for (const r of occupancyQuery.data?.rows ?? []) {
      if (r.value !== undefined && r.value > peakGuests) {
        peakGuests = r.value;
        peakTime = fmtLocalTime(r.bucketStart);
      }
    }

    let busyMinutes = 0;
    for (const r of busyMinutesQuery.data?.rows ?? []) {
      busyMinutes += r.value ?? 0;
    }

    let tablesSeated = 0;
    let totalStaySec = 0;
    for (const r of tableSessionQuery.data?.rows ?? []) {
      tablesSeated += r.count;
      totalStaySec += (r.avgSec ?? 0) * r.count;
    }
    const avgStayMinutes = tablesSeated > 0 ? Math.round(totalStaySec / tablesSeated / 60) : 0;

    let warningAlerts = 0;
    let criticalAlerts = 0;
    for (const r of capacityAlertsQuery.data?.rows ?? []) {
      const lvl = r.group?.["data.level"];
      if (lvl === "warning" || lvl === "WARNING") warningAlerts += r.count;
      if (lvl === "critical" || lvl === "CRITICAL") criticalAlerts += r.count;
    }

    return {
      peakGuests,
      peakTime,
      busyMinutes,
      tablesSeated,
      avgStayMinutes,
      warningAlerts,
      criticalAlerts,
    };
  }, [occupancyQuery.data, busyMinutesQuery.data, tableSessionQuery.data, capacityAlertsQuery.data]);

  // Aggregate live tables from status.live.tables
  const liveTables = useMemo(() => {
    const list: Array<{ id: string; name: string; state: string; seatedAt?: string }> = [];
    for (const cam of restaurantCameras) {
      const status = liveStatus[cam.id];
      // v0.7+: live values per use case; `tables` is an array of {id, name, status, isOccupied} (older engines: a map).
      type LiveTable = { id?: string; name?: string; state?: string; status?: string; isOccupied?: boolean; seatedAt?: string };
      const raw =
        readUseCaseLive<{ tables?: LiveTable[] | Record<string, LiveTable> }>(status, "restaurant_table")?.tables ??
        readUseCaseLive<{ tables?: LiveTable[] | Record<string, LiveTable> }>(status, "restaurant_counter")?.tables;
      const entries: [string, LiveTable][] = Array.isArray(raw)
        ? raw.map((t, i) => [t.id ?? String(i), { ...t, state: t.state ?? (t.isOccupied ? "OCCUPIED" : t.status ?? "EMPTY") }])
        : raw && typeof raw === "object"
          ? Object.entries(raw)
          : [];
      if (entries.length) {
        for (const [tblId, tblData] of entries) {
          list.push({
            id: tblId,
            name: tblData.name ?? tblId,
            state: tblData.state ?? "EMPTY",
            seatedAt: tblData.seatedAt,
          });
        }
      }
    }
    return list;
  }, [restaurantCameras, liveStatus]);

  return (
    <>
      <ReportsTabs />
      <PageHeader title="Food court" subtitle="Table occupancy and counter queues." date={date}>
        <CsvLink path="/api/v1/exports/events.csv" params={{ ...day, types: "capacity_alert" }} />
      </PageHeader>


      <AreaSection title={isToday ? "Today" : `Date ${date}`}>
        <Tiles>
          <Tile
            label="Peak guests"
            icon={<Users aria-hidden />}
            value={occupancyQuery.isLoading ? "…" : `${fmtNum(totals.peakGuests)} people`}
            sub={totals.peakTime !== "—" ? `at ${totals.peakTime} ${siteZoneLabel()}` : "no visits yet"}
          />
          <Tile
            label="Busy time"
            icon={<Clock aria-hidden />}
            value={busyMinutesQuery.isLoading ? "…" : `${fmtNum(totals.busyMinutes)} min`}
            sub={`above ${WARNING_CAPACITY} guests`}
          />
          <Tile
            label="Tables served"
            icon={<Utensils aria-hidden />}
            value={tableSessionQuery.isLoading ? "…" : fmtNum(totals.tablesSeated)}
            sub="table sessions recorded"
          />
          <Tile
            label="Average meal"
            icon={<Clock aria-hidden />}
            value={totals.avgStayMinutes > 0 ? `${totals.avgStayMinutes} min` : "—"}
            sub="per table session"
          />
        </Tiles>
      </AreaSection>

      <div className="mb-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {isToday && (
        <Card title="Table map">
          {liveTables.length === 0 ? (
            <p className="text-sm text-muted">No table data from the cameras yet.</p>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap gap-4 text-xs font-semibold text-ink-2">
                <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-accent" />Taken</span>
                <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] border border-line bg-white" />Free</span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {liveTables.map((t) => {
                  const isOccupied = t.state === "OCCUPIED" || t.state === "SEATED";
                  return (
                    <div
                      key={t.id}
                      className={`flex aspect-square flex-col items-center justify-center rounded-xl px-1 text-center ${
                        isOccupied ? "bg-accent text-white shadow-[0_6px_14px_rgba(110,86,207,0.25)]" : "border border-line bg-white text-ink"
                      }`}
                    >
                      <span className="text-[13px] font-extrabold">{t.name}</span>
                      <span className={`text-[11px] font-semibold ${isOccupied ? "text-[#d9dbe8]" : "text-muted"}`}>
                        {isOccupied ? "Taken" : "Free"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Card>
        )}
        <Card
          title="Occupancy"
          subtitle={`Peak per 5 minutes · warning at ${WARNING_CAPACITY}, capacity ${MAX_CAPACITY} guests`}
        >
          {chartData.length > 0 ? (
            <OccupancyChart data={chartData} warning={WARNING_CAPACITY} max={MAX_CAPACITY} />
          ) : (
            <div className="py-16 text-center text-sm text-muted">No occupancy data on {date}.</div>
          )}
        </Card>
      </div>

      <div className="mb-5 grid items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card
          title="Capacity alerts"
          subtitle={listQuery.data?.nextCursor ? `Latest ${LIST_LIMIT} alerts` : undefined}
          actions={
            <Link href="/events" className="text-sm font-extrabold text-accent hover:underline">
              All events
            </Link>
          }
        >
          <Table
            head={["Time", "Severity", "Evidence"]}
            rows={(listQuery.data?.rows ?? []).map((e) => [
              fmtLocalTime(e.time),
              <SeverityBadge key="sev" severity={e.severity} />,
              <EvidenceButton
                key="ev"
                snapshotUrl={e.snapshotUrl}
                clipUrl={e.clipUrl}
                eventId={e.id}
                evidence={e.evidence}
                title={`${e.cameraName ?? e.cameraId ?? "Resto"} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`}
              />,
            ])}
            empty={
              listQuery.isLoading
                ? "Loading alerts…"
                : (listQuery.data?.rows ?? []).length === 0
                  ? `No capacity alerts on ${date}.`
                  : undefined
            }
          />
        </Card>
        {isToday && (
          <Card title="Now" actions={<LivePausedBadge />}>
            <AreaNow stacked useCases={["restaurant_counter", "restaurant_table"]} />
          </Card>
        )}
      </div>
    </>
  );
}
