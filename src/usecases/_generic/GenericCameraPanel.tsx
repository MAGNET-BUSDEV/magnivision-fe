"use client";

import { useMemo } from "react";
import { useEventsList } from "@/api/generated/events/events";
import { useReportsEventStats } from "@/api/generated/reports/reports";
import { Card, SeverityBadge, Table, Tile } from "@/components/ui";
import { HourlyBars } from "@/components/client";
import { EvidenceButton } from "@/components/EvidenceButton";
import { fillBuckets } from "@/lib/buckets";
import { fmtLocalTime, localDayRange, localHour, siteZoneLabel, todayLocal } from "@/lib/time";
import { operatingHours } from "@/lib/util";
import type { CameraPanelProps } from "../registry";
import { summaryValues } from "./summary";

const label = (t: string) => t.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

// Day-1 panel for one use case on one camera: its live summary, today's events per hour and the latest events.
export function GenericCameraPanel({ camera, useCaseId, useCase, live }: CameraPanelProps) {
  const today = todayLocal();
  const day = localDayRange(today);
  const values = summaryValues(useCase, live);

  const statsQuery = useReportsEventStats({ ...day, bucket: "hour", cameraIds: camera.id, useCase: useCaseId });
  const listQuery = useEventsList({ ...day, cameraIds: camera.id, useCase: useCaseId, limit: 10 });

  const hourly = useMemo(() => {
    const filled = fillBuckets(statsQuery.data?.rows ?? [], day.from, day.to, "hour", (bucketStart) => ({ bucketStart, count: 0, group: {} }));
    const byHour = new Map<string, { hour: string; events: number }>();
    for (const r of filled) {
      const h = String(Number(localHour(r.bucketStart)));
      const cur = byHour.get(h) ?? { hour: h, events: 0 };
      cur.events += r.count;
      byHour.set(h, cur);
    }
    const rows = Array.from(byHour.values()).sort((a, b) => Number(a.hour) - Number(b.hour));
    return operatingHours(rows, (r) => r.events === 0);
  }, [statsQuery.data, day.from, day.to]);
  const total = hourly.reduce((a, r) => a + r.events, 0);

  return (
    <div className="flex flex-col gap-5">
      {values.length > 0 && (
        <div className="grid grid-cols-1 gap-3.5 min-[360px]:grid-cols-2 lg:grid-cols-4">
          {values.map((v) => (
            <Tile key={v.label} label={v.label} value={`${v.text}${v.unit ? ` ${v.unit}` : ""}`} sub={live ? "live from the engine" : "not reporting"} />
          ))}
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card title="Events per hour" subtitle={statsQuery.isLoading ? "Loading…" : `${total.toLocaleString("en-US")} events today`}>
          <HourlyBars data={hourly} series={[{ key: "events", label: "Events" }]} />
        </Card>
        <Card title="Latest events" subtitle={useCase?.label ?? useCaseId}>
          <Table
            head={["Time", "Event", "Severity", "Evidence"]}
            rows={(listQuery.data?.rows ?? []).map((e) => [
              fmtLocalTime(e.time).slice(0, 5),
              <span key="t" className="font-extrabold text-ink">{label(e.type)}</span>,
              <SeverityBadge key="s" severity={e.severity} />,
              <EvidenceButton
                key="ev"
                snapshotUrl={e.snapshotUrl}
                clipUrl={e.clipUrl}
                eventId={e.id}
                evidence={e.evidence}
                title={`${camera.name} · ${today} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`}
              />,
            ])}
            empty={listQuery.isLoading ? "Loading events…" : "No events from this use case today."}
          />
        </Card>
      </div>
    </div>
  );
}
