"use client";

import { useMemo } from "react";
import { Activity } from "lucide-react";
import { useEventsList } from "@/api/generated/events/events";
import { useReportsEventStats } from "@/api/generated/reports/reports";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { Card, PageHeader, SeverityBadge, Table, Tile, Tiles } from "@/components/ui";
import { HourlyBars, ReportsTabs } from "@/components/client";
import { CsvLink } from "@/components/CsvLink";
import { EvidenceButton } from "@/components/EvidenceButton";
import { fillBuckets } from "@/lib/buckets";
import { fmtLocalTime, localDayRange, localHour, siteZoneLabel } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { fmtNum, operatingHours } from "@/lib/util";

const label = (t: string) => t.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

// Day-1 report for any use case across all cameras: events by type, per hour, and the latest events.
export function GenericReportPage({ useCaseId, date: picked }: { useCaseId: string; date?: string }) {
  const today = useToday();
  const date = picked ?? today;
  const day = localDayRange(date);
  const ucQuery = useUsecasesList();
  const uc = (ucQuery.data ?? []).find((u) => u.id === useCaseId);

  const byType = useReportsEventStats({ ...day, bucket: "day", useCase: useCaseId, groupBy: "type" });
  const hourlyQuery = useReportsEventStats({ ...day, bucket: "hour", useCase: useCaseId });
  const list = useEventsList({ ...day, useCase: useCaseId, limit: 50 });

  const hourly = useMemo(() => {
    const filled = fillBuckets(hourlyQuery.data?.rows ?? [], day.from, day.to, "hour", (bucketStart) => ({ bucketStart, count: 0, group: {} }));
    const rows = filled.map((r) => ({ hour: String(Number(localHour(r.bucketStart))), events: r.count }));
    return operatingHours(rows, (r) => r.events === 0);
  }, [hourlyQuery.data, day.from, day.to]);

  const types = (uc?.events ?? []).map((e) => e.type);
  const counts = new Map<string, number>();
  for (const r of byType.data?.rows ?? []) {
    const t = String(r.group?.["type"] ?? "");
    counts.set(t, (counts.get(t) ?? 0) + r.count);
  }
  const shown = (types.length ? types : Array.from(counts.keys())).slice(0, 4);

  return (
    <>
      <ReportsTabs />
      <PageHeader title={uc?.label ?? label(useCaseId)} subtitle={uc?.description} date={date}>
        <CsvLink path="/api/v1/exports/events.csv" params={{ ...day, useCase: useCaseId }} />
      </PageHeader>

      <Tiles>
        {shown.length === 0 ? (
          <Tile label="Events" icon={<Activity aria-hidden />} value={byType.isLoading ? "…" : "0"} sub="this use case reports no event types" />
        ) : (
          shown.map((t) => (
            <Tile key={t} label={label(t)} icon={<Activity aria-hidden />} value={byType.isLoading ? "…" : fmtNum(counts.get(t) ?? 0)} sub="events on this day" />
          ))
        )}
      </Tiles>

      <div className="mb-5 grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card title="Events per hour">
          <HourlyBars data={hourly} series={[{ key: "events", label: "Events" }]} />
        </Card>
        <Card title="Latest events" subtitle="Newest first, all cameras">
          <Table
            head={["Time", "Event", "Camera", "Severity", "Evidence"]}
            rows={(list.data?.rows ?? []).map((e) => [
              fmtLocalTime(e.time),
              <span key="t" className="font-extrabold text-ink">{label(e.type)}</span>,
              e.cameraName ?? e.cameraId ?? "—",
              <SeverityBadge key="s" severity={e.severity} />,
              <EvidenceButton
                key="ev"
                snapshotUrl={e.snapshotUrl}
                clipUrl={e.clipUrl}
                eventId={e.id}
                evidence={e.evidence}
                title={`${e.cameraName ?? e.cameraId ?? "Camera"} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`}
              />,
            ])}
            empty={list.isLoading ? "Loading events…" : `No events on ${date}.`}
          />
        </Card>
      </div>
    </>
  );
}
