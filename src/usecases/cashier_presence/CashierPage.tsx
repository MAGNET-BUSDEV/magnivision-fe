"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Store, UserX, Clock, Users, Video } from "lucide-react";
import {
  useReportsEventStats,
  useReportsIntervalStats,
} from "@/api/generated/reports/reports";
import { useEventsList } from "@/api/generated/events/events";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { useStatus } from "@/live";
import {
  Badge,
  BTN_SECONDARY,
  GLASS_SURFACE,
  PageHeader,
  Card,
  Table,
  Tile,
  Tiles,
  SeverityBadge,
} from "@/components/ui";
import { HourlyBars, ReportsTabs } from "@/components/client";
import { CsvLink } from "@/components/CsvLink";
import { EvidenceButton } from "@/components/EvidenceButton";
import { LivePausedBadge } from "@/components/LivePausedBadge";
import { AreaSection } from "@/components/area";
import { fillBuckets } from "@/lib/buckets";
import { fmtLocalTime, localDayRange, localHour, siteZoneLabel } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { fmtNum } from "@/lib/util";
import { runsAnyOf, readUseCaseLive } from "@/lib/camera-usecases";

const TYPES = "cashier_unattended,customer_waiting";
const LIST_LIMIT = 200;

export function CashierPage({ date: picked }: { date?: string }) {
  const today = useToday();
  const date = picked ?? today;
  const isToday = date === today;
  const day = localDayRange(date);

  // Unattended total per desk per day
  const unattendedDayQuery = useReportsIntervalStats({
    ...day,
    bucket: "day",
    kind: "desk_unattended",
    groupBy: "camera",
  });

  // Unattended per hour for distribution chart
  const unattendedHourQuery = useReportsIntervalStats({
    ...day,
    bucket: "hour",
    kind: "desk_unattended",
    groupBy: "camera",
  });

  // Alert counts per desk & type
  const alertStatsQuery = useReportsEventStats({
    ...day,
    bucket: "day",
    types: TYPES,
    groupBy: "camera,type",
  });

  // Longest absence
  const maxAbsenceQuery = useReportsEventStats({
    ...day,
    bucket: "day",
    types: "cashier_unattended",
    max: "absentSec",
  });

  // Longest wait
  const maxWaitQuery = useReportsEventStats({
    ...day,
    bucket: "day",
    types: "customer_waiting",
    max: "waitingSec",
  });

  // Alert events list
  const listQuery = useEventsList({
    ...day,
    types: TYPES,
    limit: LIST_LIMIT,
  });

  const camerasQuery = useCamerasList();
  const { cameras: liveStatus, paused } = useStatus();

  // Find cameras dedicated to cashier presence
  const cashierCameras = useMemo(() => {
    return (camerasQuery.data ?? []).filter((c) => runsAnyOf(c, ["cashier_presence"]));
  }, [camerasQuery.data]);

  // Hourly unattended minutes chart data
  const hourlyData = useMemo(() => {
    const rawRows = unattendedHourQuery.data?.rows ?? [];
    const filled = fillBuckets(
      rawRows,
      day.from,
      day.to,
      "hour",
      (bucketStart) => ({ bucketStart, count: 0, totalSec: 0 })
    );

    const map = new Map<number, { hour: number; unattendedMin: number }>();
    for (const r of filled) {
      const h = Number(localHour(r.bucketStart));
      const cur = map.get(h) ?? { hour: h, unattendedMin: 0 };
      cur.unattendedMin += Math.round((r.totalSec ?? 0) / 60);
      map.set(h, cur);
    }

    return Array.from(map.values()).sort((a, b) => a.hour - b.hour);
  }, [unattendedHourQuery.data, day.from, day.to]);

  // Desk breakdown table
  const deskSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        cameraId: string;
        cameraName: string;
        unattendedMinutes: number;
        unattendedAlerts: number;
        waitingAlerts: number;
      }
    >();

    const camNameMap = new Map((camerasQuery.data ?? []).map((c) => [c.id, c.name]));

    for (const r of unattendedDayQuery.data?.rows ?? []) {
      const camId = r.cameraId || "default";
      const cur = map.get(camId) ?? {
        cameraId: camId,
        cameraName: camNameMap.get(camId) ?? camId,
        unattendedMinutes: 0,
        unattendedAlerts: 0,
        waitingAlerts: 0,
      };
      cur.unattendedMinutes += Math.round((r.totalSec ?? 0) / 60);
      map.set(camId, cur);
    }

    for (const r of alertStatsQuery.data?.rows ?? []) {
      const camId = (r.group?.["camera"] as string) || "default";
      const type = r.group?.["type"] as string;
      const cur = map.get(camId) ?? {
        cameraId: camId,
        cameraName: camNameMap.get(camId) ?? camId,
        unattendedMinutes: 0,
        unattendedAlerts: 0,
        waitingAlerts: 0,
      };
      if (type === "cashier_unattended") cur.unattendedAlerts += r.count;
      if (type === "customer_waiting") cur.waitingAlerts += r.count;
      map.set(camId, cur);
    }

    return Array.from(map.values());
  }, [unattendedDayQuery.data, alertStatsQuery.data, camerasQuery.data]);

  // Aggregate totals
  const totals = useMemo(() => {
    let totalUnattendedSec = 0;
    for (const r of unattendedDayQuery.data?.rows ?? []) {
      totalUnattendedSec += r.totalSec ?? 0;
    }

    let maxAbsentSec = 0;
    for (const r of maxAbsenceQuery.data?.rows ?? []) {
      if (typeof r.max === "number" && r.max > maxAbsentSec) maxAbsentSec = r.max;
    }

    let maxWaitSec = 0;
    for (const r of maxWaitQuery.data?.rows ?? []) {
      if (typeof r.max === "number" && r.max > maxWaitSec) maxWaitSec = r.max;
    }

    return {
      unattendedMinutes: Math.round(totalUnattendedSec / 60),
      maxAbsentSec,
      maxWaitSec,
    };
  }, [unattendedDayQuery.data, maxAbsenceQuery.data, maxWaitQuery.data]);

  const fmtDur = (sec: number) => (sec > 0 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : "—");

  return (
    <>
      <ReportsTabs />
      <PageHeader title="Counters" subtitle="Staff presence and queues at the ticket counters." date={date}>
        <CsvLink path="/api/v1/exports/events.csv" params={{ ...day, types: TYPES }} />
      </PageHeader>


      {isToday && cashierCameras.length > 0 && (
        <AreaSection title="Now">
          <div className="mb-1 flex justify-end">
            <LivePausedBadge />
          </div>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {cashierCameras.map((cam) => {
              const status = liveStatus[cam.id];
              const live = readUseCaseLive<{ state?: string; clerkPresent?: boolean; clerkCount?: number; visitorCount?: number }>(status, "cashier_presence");
              const offline = !status || !live;
              const isManned = !offline && (live.clerkPresent === true || live.state === "MANNED" || live.state === "PRESENT" || (live.clerkCount ?? 0) > 0);
              return (
                <div key={cam.id} className={`${GLASS_SURFACE} flex flex-col gap-3.5 rounded-3xl p-[22px] ${!offline && !isManned ? "shadow-[0_0_0_2px_#d92d20,0_12px_32px_rgba(27,26,46,0.06)]" : ""}`}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-lg font-extrabold text-ink">{cam.name}</span>
                    {offline ? (
                      <Badge tone="off">Camera offline</Badge>
                    ) : isManned ? (
                      <Badge tone="good">Staffed</Badge>
                    ) : (
                      <Badge tone="crit">Desk unattended</Badge>
                    )}
                  </span>
                  <span className="grid grid-cols-2 gap-3">
                    <span className="flex flex-col">
                      <span className="text-[13px] text-muted">Staff</span>
                      <span className="text-2xl font-extrabold tabular-nums">{offline ? "—" : live.clerkCount ?? 0}</span>
                    </span>
                    <span className="flex flex-col">
                      <span className="text-[13px] text-muted">Queue</span>
                      <span className="text-2xl font-extrabold tabular-nums">{offline ? "—" : live.visitorCount ?? 0}</span>
                    </span>
                  </span>
                  <Link href={`/live?cam=${encodeURIComponent(cam.id)}`} className={`${BTN_SECONDARY} min-h-10 w-full justify-start`}>
                    <Video aria-hidden className="size-[18px]" /> Open camera
                  </Link>
                </div>
              );
            })}
          </div>
        </AreaSection>
      )}

      <AreaSection title={isToday ? "Today" : `Date ${date}`}>
        <Tiles>
          <Tile
            label="Total unattended"
            icon={<UserX aria-hidden />}
            value={unattendedDayQuery.isLoading ? "…" : `${fmtNum(totals.unattendedMinutes)} min`}
            sub="all desks"
          />
          <Tile label="Longest unattended" icon={<Clock aria-hidden />} value={fmtDur(totals.maxAbsentSec)} sub="one stretch without staff" />
          <Tile label="Longest wait" icon={<Users aria-hidden />} value={fmtDur(totals.maxWaitSec)} sub="visitors at the desk" />
          <Tile
            label="Desks monitored"
            icon={<Store aria-hidden />}
            value={camerasQuery.isLoading ? "…" : fmtNum(cashierCameras.length)}
            sub="cashier presence cameras"
          />
        </Tiles>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Card title="Unattended minutes per hour">
            <HourlyBars data={hourlyData} unit=" m" series={[{ key: "unattendedMin", label: "Unattended min" }]} />
          </Card>

          <Card title="Per desk" subtitle="Unattended minutes and alert count">
            <Table
              head={["Desk", "Unattended", "Alerts"]}
              align={["left", "right", "right"]}
              rows={deskSummary.map((d) => [
                <span key="c" className="font-extrabold text-ink">
                  {d.cameraName}
                </span>,
                `${fmtNum(d.unattendedMinutes)} min`,
                fmtNum(d.unattendedAlerts + d.waitingAlerts),
              ])}
              empty={unattendedDayQuery.isLoading ? "Loading desks…" : deskSummary.length === 0 ? "No desk data." : undefined}
            />
          </Card>
        </div>
      </AreaSection>

      <AreaSection title="History">
        <Card
          title="Desk alerts"
          subtitle={listQuery.data?.nextCursor ? `Showing the latest ${LIST_LIMIT} alerts` : "Newest first"}
          actions={
            <Link href="/events" className="text-sm font-extrabold text-accent hover:underline">
              All events
            </Link>
          }
        >
          <Table
            head={["Time", "Alert", "Desk", "Duration", "Severity", "Evidence"]}
            rows={(listQuery.data?.rows ?? []).map((e) => [
              fmtLocalTime(e.time),
              <span key="t" className="font-bold text-ink">
                {e.type === "cashier_unattended" ? "Cashier away" : "Visitors waiting"}
              </span>,
              e.cameraName ?? e.cameraId ?? "—",
              <span key="d" className="font-mono text-xs font-semibold text-ink">
                {fmtDur(Number(e.type === "cashier_unattended" ? e.data.absentSec ?? 0 : e.data.waitingSec ?? 0))}
              </span>,
              <SeverityBadge key="sev" severity={e.severity} />,
              <EvidenceButton
                key="ev"
                snapshotUrl={e.snapshotUrl}
                clipUrl={e.clipUrl}
                eventId={e.id}
                evidence={e.evidence}
                title={`${e.cameraName ?? e.cameraId ?? "Desk"} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`}
              />,
            ])}
            empty={
              listQuery.isLoading
                ? "Loading alerts…"
                : (listQuery.data?.rows ?? []).length === 0
                  ? `No desk alerts on ${date}.`
                  : undefined
            }
          />
        </Card>
      </AreaSection>
    </>
  );
}
