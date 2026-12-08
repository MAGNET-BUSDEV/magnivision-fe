"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Car, ArrowRightLeft, Clock, ShieldCheck } from "lucide-react";
import { useReportsEventStats } from "@/api/generated/reports/reports";
import { useEventsList } from "@/api/generated/events/events";
import { Badge, Card, PageHeader, Segmented, Table, Tile, Tiles, Mono } from "@/components/ui";
import { HourlyBars, ReportsTabs } from "@/components/client";
import { CsvLink } from "@/components/CsvLink";
import { EvidenceButton } from "@/components/EvidenceButton";
import { AreaNow, AreaSection } from "@/components/area";
import { fillBuckets } from "@/lib/buckets";
import { fmtLocalTime, localDayRange, localDaysRange, localHour, siteZoneLabel } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { fmtNum } from "@/lib/util";

const TYPE = "vehicle_crossing";
const LIST_LIMIT = 200;
const VEHICLE_LABEL: Record<string, string> = { car: "Car", bus: "Bus", motorcycle: "Motorcycle", truck: "Truck / logistics" };

export function VehiclesPage({ date: picked }: { date?: string }) {
  const today = useToday();
  const date = picked ?? today;
  const isToday = date === today;
  const day = localDayRange(date);
  const days14 = localDaysRange(date, 14);

  // Hourly crossing stats by direction
  const hoursQuery = useReportsEventStats({
    ...day,
    bucket: "hour",
    types: TYPE,
    groupBy: "data.direction",
  });

  // Type x Direction breakdown for the selected day
  const typeDirQuery = useReportsEventStats({
    ...day,
    bucket: "day",
    types: TYPE,
    groupBy: "data.vehicleType,data.direction",
  });

  // 14-day history for reconciliation
  const daysQuery = useReportsEventStats({
    ...days14,
    bucket: "day",
    types: TYPE,
    groupBy: "data.direction",
  });

  // Filter state for crossing event stream
  const [filterDirection, setFilterDirection] = useState<string>("ALL");
  const [filterVehicleType, setFilterVehicleType] = useState<string>("ALL");

  const whereFilter = useMemo(() => {
    const parts: string[] = [];
    if (filterDirection !== "ALL") parts.push(`data.direction:${filterDirection}`);
    if (filterVehicleType !== "ALL") parts.push(`data.vehicleType:${filterVehicleType}`);
    return parts.length > 0 ? parts.join(",") : undefined;
  }, [filterDirection, filterVehicleType]);

  const listQuery = useEventsList({
    ...day,
    types: TYPE,
    where: whereFilter,
    limit: LIST_LIMIT,
  });

  // Process Hourly Data with fillBuckets
  const hourlyData = useMemo(() => {
    const rawRows = hoursQuery.data?.rows ?? [];
    const filled = fillBuckets(
      rawRows,
      day.from,
      day.to,
      "hour",
      (bucketStart) => ({ bucketStart, count: 0, group: {} })
    );

    const map = new Map<number, { hour: number; entry: number; exit: number }>();
    for (const r of filled) {
      const h = Number(localHour(r.bucketStart));
      const existing = map.get(h) ?? { hour: h, entry: 0, exit: 0 };
      const group = r.group as Record<string, unknown> | undefined;
      const dir = group?.["data.direction"];
      if (dir === "ENTRY") existing.entry += r.count;
      else if (dir === "EXIT") existing.exit += r.count;
      map.set(h, existing);
    }

    return Array.from(map.values()).sort((a, b) => a.hour - b.hour);
  }, [hoursQuery.data, day.from, day.to]);

  // Aggregate totals
  const totals = useMemo(() => {
    let totalEntries = 0;
    let totalExits = 0;

    for (const r of hourlyData) {
      totalEntries += r.entry;
      totalExits += r.exit;
    }

    // Peak hour
    let peakHour = 0;
    let maxFlow = 0;
    for (const r of hourlyData) {
      if (r.entry > maxFlow) {
        maxFlow = r.entry;
        peakHour = r.hour;
      }
    }

    return {
      entries: totalEntries,
      exits: totalExits,
      inside: isToday ? totalEntries - totalExits : totalEntries - totalExits,
      peakHour: maxFlow > 0 ? peakHour : null,
      peakCount: maxFlow,
    };
  }, [hourlyData, isToday]);

  // Type x Direction breakdown matrix
  const vehicleMatrix = useMemo(() => {
    const matrix: Record<string, { entry: number; exit: number }> = {};
    for (const r of typeDirQuery.data?.rows ?? []) {
      const vType = (r.group?.["data.vehicleType"] as string) || "other";
      const dir = r.group?.["data.direction"] as string;
      if (!matrix[vType]) matrix[vType] = { entry: 0, exit: 0 };
      if (dir === "ENTRY") matrix[vType].entry += r.count;
      if (dir === "EXIT") matrix[vType].exit += r.count;
    }
    return matrix;
  }, [typeDirQuery.data]);

  // 14-day summary list
  const historyDays = useMemo(() => {
    const dayMap = new Map<string, { date: string; entry: number; exit: number }>();
    for (const r of daysQuery.data?.rows ?? []) {
      const d = r.bucketStart.slice(0, 10);
      const cur = dayMap.get(d) ?? { date: d, entry: 0, exit: 0 };
      const dir = r.group?.["data.direction"];
      if (dir === "ENTRY") cur.entry += r.count;
      if (dir === "EXIT") cur.exit += r.count;
      dayMap.set(d, cur);
    }
    return Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [daysQuery.data]);

  return (
    <>
      <ReportsTabs />
      <PageHeader title="Gate" subtitle="Vehicles in and out at the gate cameras." date={date}>
        <CsvLink path="/api/v1/exports/events.csv" params={{ ...day, types: TYPE }} />
      </PageHeader>


      <AreaSection title={isToday ? "Today" : `Date ${date}`}>
      <Tiles>
        <Tile
          label="In"
          icon={<Car aria-hidden />}
          value={hoursQuery.isLoading ? "…" : fmtNum(totals.entries)}
          sub="crossed the entry count line"
        />
        <Tile
          label="Out"
          icon={<ArrowRightLeft aria-hidden />}
          value={hoursQuery.isLoading ? "…" : fmtNum(totals.exits)}
          sub="crossed the exit count line"
        />
        <Tile
          label={isToday ? "Inside now" : "Difference that day"}
          icon={<ShieldCheck aria-hidden />}
          value={hoursQuery.isLoading ? "…" : fmtNum(totals.inside)}
          sub="in − out"
        />
        <Tile
          label="Busiest hour"
          icon={<Clock aria-hidden />}
          value={totals.peakHour !== null ? `${totals.peakHour}:00 ${siteZoneLabel()}` : "—"}
          sub={
            totals.peakHour !== null
              ? `${fmtNum(totals.peakCount)} vehicles in`
              : "no traffic yet"
          }
        />
      </Tiles>
      </AreaSection>

      <div className="mb-5 grid items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card
            title="Vehicles per hour"
          >
            <HourlyBars
              data={hourlyData}
              series={[
                { key: "entry", label: "In" },
                { key: "exit", label: "Out" },
              ]}
            />
          </Card>
          <Card
            title="Crossing log"
            subtitle={
              listQuery.data?.nextCursor
                ? `Showing the latest ${LIST_LIMIT} vehicles`
                : "Newest first"
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Segmented
                  label="Direction"
                  value={filterDirection}
                  onChange={setFilterDirection}
                  options={[
                    { value: "ALL", label: "Both directions" },
                    { value: "ENTRY", label: "In" },
                    { value: "EXIT", label: "Out" },
                  ]}
                />

                <select
                  aria-label="Type"
                  value={filterVehicleType}
                  onChange={(e) => setFilterVehicleType(e.target.value)}
                  className="h-[42px] cursor-pointer rounded-xl border border-ink/[0.06] bg-white/[0.65] px-3 text-[13px] font-extrabold text-ink focus:ring-2 focus:ring-accent/30 focus:outline-none"
                >
                  <option value="ALL">All types</option>
                  <option value="car">Car</option>
                  <option value="bus">Bus</option>
                  <option value="motorcycle">Motorcycle</option>
                  <option value="truck">Truck / logistics</option>
                </select>
              </div>
            }
          >
            <Table
              head={["Time", "Direction", "Type", "Camera", "Tracker", "Evidence"]}
              rows={(listQuery.data?.rows ?? []).map((e) => [
                fmtLocalTime(e.time),
                e.data.direction === "ENTRY" ? (
                  <Badge key="dir" tone="violet">In</Badge>
                ) : (
                  <Badge key="dir" tone="info">Out</Badge>
                ),
                <span key="vtype" className="font-semibold text-ink">
                  {VEHICLE_LABEL[e.data.vehicleType as string] ?? ((e.data.vehicleType as string) || "—")}
                </span>,
                e.cameraName ?? e.cameraId ?? "—",
                <span key="tr" className="text-xs">
                  <Mono>{typeof e.data.trackerId === "number" ? e.data.trackerId : "—"}</Mono>
                </span>,
                <EvidenceButton
                  key="ev"
                  snapshotUrl={e.snapshotUrl}
                  clipUrl={e.clipUrl}
                  eventId={e.id}
                  evidence={e.evidence}
                  title={`${e.cameraName ?? e.cameraId ?? "Gate"} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`}
                />,
              ])}
              empty={
                listQuery.isLoading
                  ? "Loading crossings…"
                  : (listQuery.data?.rows ?? []).length === 0
                  ? `No matching vehicle crossings on ${date}.`
                  : undefined
              }
            />
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {isToday && (
            <Card title="Now">
              <AreaNow useCases={["vehicle_gate"]} />
            </Card>
          )}
          <Card
            title="Vehicle types"
          >
            <Table
              head={["Type", "In", "Out"]}
              align={["left", "right", "right"]}
              rows={Object.entries(vehicleMatrix).map(([vType, counts]) => [
                <span key="t" className="font-extrabold text-ink capitalize">
                  {VEHICLE_LABEL[vType] ?? vType}
                </span>,
                fmtNum(counts.entry),
                fmtNum(counts.exit),
              ])}
              empty={
                typeDirQuery.isLoading
                  ? "Loading…"
                  : Object.keys(vehicleMatrix).length === 0
                  ? "No vehicles yet."
                  : undefined
              }
            />
          </Card>
          <Card
            title="Last 14 days"
            subtitle="For entry ticket reconciliation"
          >
            <Table
              head={["Date", "In", "Out"]}
              align={["left", "right", "right"]}
              rows={historyDays.map((r) => [
                <Link
                  key="d"
                  href={r.date === today ? "/vehicles" : `/vehicles?date=${r.date}`}
                  className={`font-bold transition-colors hover:text-accent hover:underline ${
                    r.date === date ? "font-extrabold text-accent" : "text-ink-2"
                  }`}
                >
                  {r.date}
                </Link>,
                fmtNum(r.entry),
                fmtNum(r.exit),
              ])}
              empty={daysQuery.isLoading ? "Loading…" : "No history."}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
