"use client";

import Link from "next/link";
import { Clock, Hourglass, Ticket, Undo2 } from "lucide-react";
import { useReportsEventStats } from "@/api/generated/reports/reports";
import { useEventsList } from "@/api/generated/events/events";
import { Badge, Card, Mono, PageHeader, Table, Tile, Tiles } from "@/components/ui";
import { AreaNow, AreaSection } from "@/components/area";
import { HourlyBars, ReportsTabs } from "@/components/client";
import { CsvLink } from "@/components/CsvLink";
import { EvidenceButton } from "@/components/EvidenceButton";
import { fmtLocalTime, localDayRange, localDaysRange, siteZoneLabel } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { fmtNum } from "@/lib/util";
import { DIRECTION, ridesView } from "./rides-view";

const TYPE = "horse_crossing";
const LIST_LIMIT = 200;

// The reference page for the use-case reports: numbers from /reports, rows from /events, evidence from the
// row URLs, CSV from /exports. data.changed refetches all three (src/live), so there is no polling here.
// Without a date it follows today, across midnight.
export function RidesPage({ date: picked }: { date?: string }) {
  const today = useToday();
  const date = picked ?? today;
  const isToday = date === today;
  const day = localDayRange(date);
  const days14 = localDaysRange(date, 14);

  const hours = useReportsEventStats({ ...day, bucket: "hour", types: TYPE, groupBy: DIRECTION });
  const days = useReportsEventStats({ ...days14, bucket: "day", types: TYPE, groupBy: DIRECTION });
  const list = useEventsList({ ...day, types: TYPE, limit: LIST_LIMIT });

  const view = hours.data && days.data ? ridesView(hours.data.rows, days.data.rows, date, days14.from, days14.to) : null;
  const error = (hours.error ?? days.error ?? list.error) as Error | null;
  const value = (n: number | undefined) => (view ? fmtNum(n ?? 0) : "…");

  return (
    <>
      <ReportsTabs />
      <PageHeader title="Rides" subtitle="Departures and returns counted at the ride station." date={date}>
        <CsvLink path="/api/v1/exports/events.csv" params={{ ...day, types: TYPE }} />
      </PageHeader>


      {error && (
        <div role="alert" className="mb-4 rounded-2xl border border-crit/25 bg-crit-bg px-4 py-2.5 text-xs font-bold text-crit-ink">
          Couldn&apos;t load ride data: {error.message}
        </div>
      )}

      <AreaSection title={isToday ? "Today" : `Date ${date}`}>
      <Tiles>
        <Tile label="Departed" icon={<Ticket aria-hidden />} value={value(view?.departures)} sub="horses crossing the start line" />
        <Tile label="Returned" icon={<Undo2 aria-hidden />} value={value(view?.returns)} sub="finished one round" />
        <Tile
          label={isToday ? "On the track" : "End-of-day difference"}
          icon={<Hourglass aria-hidden />}
          value={value(view?.onTrack)}
          sub={isToday ? "departed − returned" : "not recorded as returned at closing"}
        />
        <Tile
          label="Busiest hour"
          icon={<Clock aria-hidden />}
          value={!view ? "…" : view.busiestHour ? `${view.busiestHour}:00 ${siteZoneLabel()}` : "—"}
          sub={
            view?.busiestHour
              ? `${view.hourly.find((h) => h.hour === view.busiestHour)?.departures ?? 0} departures`
              : "no activity yet"
          }
        />
      </Tiles>

      <div className="mb-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Activity per hour">
          <HourlyBars
            data={view?.hourly ?? []}
            series={[
              { key: "departures", label: "Departed" },
              { key: "returns", label: "Returned" },
            ]}
          />
        </Card>
        <Card title="Last 14 days" subtitle="For ticket reconciliation">
          <Table
            maxH="max-h-64"
            head={["Date", "Departed", "Returned"]}
            align={["left", "right", "right"]}
            rows={(view?.days ?? []).map((r) => [
              <Link
                key="d"
                href={r.date === today ? "/rides" : `/rides?date=${r.date}`}
                className={`font-bold transition-colors hover:text-accent hover:underline ${r.date === date ? "font-extrabold text-accent" : "text-ink-2"}`}
              >
                {r.date}
              </Link>,
              fmtNum(r.departures),
              fmtNum(r.returns),
            ])}
            empty={view ? "No data." : "Loading…"}
          />
        </Card>
      </div>
      </AreaSection>

      <AreaSection title="History">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <Card
        title="Crossing log"
        subtitle={list.data?.nextCursor ? `Showing the latest ${LIST_LIMIT} crossings` : "Newest first"}
      >
        <Table
          head={["Time", "Direction", "Camera", "Tracker", "Evidence"]}
          rows={(list.data?.rows ?? []).map((e) => [
            fmtLocalTime(e.time),
            e.data.direction === "DEPARTURE" ? (
              <Badge key="d" tone="violet">Departed</Badge>
            ) : (
              <Badge key="d" tone="info">Returned</Badge>
            ),
            e.cameraName ?? e.cameraId ?? "—",
            <Mono key="t">{typeof e.data.trackerId === "number" ? e.data.trackerId : "—"}</Mono>,
            <EvidenceButton
              key="v"
              snapshotUrl={e.snapshotUrl}
              clipUrl={e.clipUrl}
              eventId={e.id}
              evidence={e.evidence}
              title={`${e.cameraName ?? e.cameraId ?? "Camera"} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`}
            />,
          ])}
          empty={list.isPending ? "Loading…" : `No horse ride crossings on ${date}.`}
        />
      </Card>
      {isToday && (
        <Card title="Now">
          <AreaNow stacked useCases={["horse_riding"]} />
        </Card>
      )}
      </div>
      </AreaSection>
    </>
  );
}
