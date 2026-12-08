"use client";

import { SystemLogTabs, SettingsTabs } from "@/components/client";
import { useState, useMemo } from "react";
import {
  Server,
  Activity,
  AlertOctagon,
  RefreshCw,
  Cpu,
  WifiOff,
} from "lucide-react";
import { useSystemLogSystemEvents } from "@/api/generated/system-log/system-log";
import { useIntervalsList } from "@/api/generated/intervals/intervals";
import { RequireRole } from "@/auth/RequireRole";
import { PageHeader, Card, Table, SeverityBadge, Mono } from "@/components/ui";
import { CsvLink } from "@/components/CsvLink";
import { fmtLocalTime, localDayRange } from "@/lib/time";
import { useToday } from "@/lib/useToday";

export function SystemEventsPage() {
  const today = useToday();
  const [pickedDate, setPickedDate] = useState(today);
  const day = localDayRange(pickedDate);

  const [selectedType, setSelectedType] = useState<string>("ALL");

  // System events query
  const eventsQuery = useSystemLogSystemEvents({
    from: day.from,
    to: day.to,
    types: selectedType !== "ALL" ? selectedType : undefined,
    limit: 200,
  });

  // Camera downtime intervals query
  const downtimeQuery = useIntervalsList({
    from: day.from,
    to: day.to,
    useCase: "system",
    kind: "camera_offline",
    limit: 100,
  });

  // Combine and sort events and downtime intervals
  const combinedEntries = useMemo(() => {
    const list: Array<{
      id: string;
      time: string;
      type: string;
      source: "EVENT" | "DOWNTIME";
      severity: string;
      target: string;
      details: string;
    }> = [];

    for (const e of eventsQuery.data?.rows ?? []) {
      const dataStr = Object.entries(e.data ?? {})
        .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
        .join(", ");
      list.push({
        id: e.id,
        time: e.time,
        type: e.type,
        source: "EVENT",
        severity: e.severity,
        target: e.cameraName ?? e.cameraId ?? "AI Engine",
        details: dataStr || "—",
      });
    }

    if (selectedType === "ALL" || selectedType === "camera_offline") {
      for (const inv of downtimeQuery.data?.rows ?? []) {
        const dur = inv.durationSec ? `${Math.floor(inv.durationSec / 60)}m ${inv.durationSec % 60}s` : "Still offline";
        list.push({
          id: inv.id,
          time: inv.start,
          type: "camera_offline",
          source: "DOWNTIME",
          severity: "warning",
          target: inv.cameraName ?? inv.cameraId ?? "Camera",
          details: `Camera downtime: ${dur} (${inv.endReason || "Connection lost"})`,
        });
      }
    }

    return list.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  }, [eventsQuery.data, downtimeQuery.data, selectedType]);

  return (
    <RequireRole min="MANAGER">
      <SettingsTabs />
      <PageHeader
        title="System log"
        subtitle="Change history, sign-ins and engine reports."
        date={pickedDate}
      >
        <CsvLink
          path="/api/v1/system-log/system-events.csv"
          params={{
            from: day.from,
            to: day.to,
            types: selectedType !== "ALL" ? selectedType : undefined,
          }}
        />
      </PageHeader>
      <SystemLogTabs />

      {/* Filter toolbar */}
      <div className="mb-5 grid rounded-3xl border border-white/80 bg-white/[0.66] p-[18px] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] items-end grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-[13px] font-extrabold text-ink">
            System event type
          </label>
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="w-full min-h-11 rounded-xl border border-ink/10 bg-white py-2.5 px-4 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="ALL">All system events and downtime</option>
            <option value="camera_offline">Camera downtime (camera_offline)</option>
            <option value="engine_started">Engine started (engine_started)</option>
            <option value="events_dropped">Events dropped (events_dropped)</option>
            <option value="config_rejected">Config rejected (config_rejected)</option>
            <option value="model_validation_failed">Model validation failed (model_validation_failed)</option>
          </select>
        </div>
      </div>

      <Card
        title={`System events (${combinedEntries.length})`}
        subtitle="Pipeline events together with camera downtime"
      >
        <Table
          head={[
            "Time",
            "Event type",
            "Source / target",
            "Severity",
            "Details",
          ]}
          rows={combinedEntries.map((e) => [
            fmtLocalTime(e.time),

            <span key="type" className="font-mono text-xs font-bold text-forest">
              {e.type}
            </span>,

            <span key="target" className="text-xs font-semibold text-ink">
              {e.target}
            </span>,

            <SeverityBadge key="sev" severity={e.severity} />,

            <span key="det" className="text-xs text-ink-2 line-clamp-2" title={e.details}>
              {e.details}
            </span>,
          ])}
          empty={
            eventsQuery.isLoading || downtimeQuery.isLoading
              ? "Loading system events…"
              : combinedEntries.length === 0
              ? `No system events on ${pickedDate}.`
              : undefined
          }
        />
      </Card>
    </RequireRole>
  );
}
