"use client";

import { useState, useMemo } from "react";
import { useIntervalsList } from "@/api/generated/intervals/intervals";
import { useReportsIntervalStats } from "@/api/generated/reports/reports";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { PageHeader, Card, Table } from "@/components/ui";
import { ReportsTabs } from "@/components/client";
import { CsvLink } from "@/components/CsvLink";
import { fmtLocalTime, localDayRange, siteZoneLabel } from "@/lib/time";
import { useToday } from "@/lib/useToday";

const kindLabel = (kind: string) => {
  const t = kind.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const mins = (sec: number) => (sec >= 3600 ? `${(sec / 3600).toFixed(1)} h` : `${Math.round(sec / 60)} min`);

// One summary tile per interval kind for the day (GET /reports/intervals/stats): total time, count and average.
function KindTile({ kind, useCase, from, to, on, onPick }: { kind: string; useCase: string; from: string; to: string; on: boolean; onPick: () => void }) {
  const q = useReportsIntervalStats({ from, to, kind, useCase, bucket: "day" });
  const rows = q.data?.rows ?? [];
  const total = rows.reduce((a, r) => a + r.totalSec, 0);
  const count = rows.reduce((a, r) => a + r.count, 0);
  const avgs = rows.filter((r) => r.avgSec != null);
  const avg = avgs.length ? avgs.reduce((a, r) => a + (r.avgSec ?? 0) * r.count, 0) / Math.max(1, avgs.reduce((a, r) => a + r.count, 0)) : null;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className={`flex min-w-0 cursor-pointer flex-col gap-1 rounded-[20px] border px-[18px] py-4 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] transition-colors ${
        on ? "border-accent bg-white" : "border-white/80 bg-white/[0.66] hover:bg-white"
      }`}
    >
      <span className="truncate text-[13px] font-bold text-muted">{kindLabel(kind)}</span>
      <span className="text-[26px] font-extrabold tracking-[-0.02em] text-ink tabular-nums">{q.isLoading ? "…" : mins(total)}</span>
      <span className="truncate text-[12.5px] text-muted">
        {count} interval{count === 1 ? "" : "s"}
        {avg != null ? ` · ${mins(avg)} average` : ""}
      </span>
    </button>
  );
}

export function IntervalsExplorerPage({ date: picked }: { date?: string } = {}) {
  const today = useToday();
  const pickedDate = picked ?? today;
  const day = localDayRange(pickedDate);

  const usecasesQuery = useUsecasesList();
  const camerasQuery = useCamerasList();

  // Extract all available interval kinds from all use cases plus system
  const availableKinds = useMemo(() => {
    const list: Array<{ kind: string; label: string; useCase: string }> = [
      { kind: "camera_offline", label: "Camera offline (system)", useCase: "system" },
    ];
    for (const uc of usecasesQuery.data ?? []) {
      for (const inv of uc.intervals ?? []) {
        if (!list.some((item) => item.kind === inv.kind)) {
          list.push({
            kind: inv.kind,
            label: `${kindLabel(inv.kind)} (${uc.label})`,
            useCase: uc.id,
          });
        }
      }
    }
    return list;
  }, [usecasesQuery.data]);

  const [selectedKind, setSelectedKind] = useState<string>("desk_unattended");
  const [selectedCamera, setSelectedCamera] = useState<string>("ALL");

  // Determine active useCase for query
  const activeUseCase = useMemo(() => {
    const match = availableKinds.find((k) => k.kind === selectedKind);
    return match?.useCase;
  }, [availableKinds, selectedKind]);

  const intervalsQuery = useIntervalsList({
    from: day.from,
    to: day.to,
    kind: selectedKind || undefined,
    useCase: activeUseCase,
    cameraIds: selectedCamera !== "ALL" ? selectedCamera : undefined,
    limit: 300,
  });

  const intervals = useMemo(() => intervalsQuery.data?.rows ?? [], [intervalsQuery.data?.rows]);

  // Group intervals by camera for Timeline visualization
  const dayStartMs = Date.parse(day.from);
  const dayEndMs = Date.parse(day.to);
  const dayTotalMs = dayEndMs - dayStartMs;

  const cameraTimelineMap = useMemo(() => {
    const map = new Map<string, typeof intervals>();
    for (const inv of intervals) {
      const cam = inv.cameraName ?? inv.cameraId ?? "General camera";
      const list = map.get(cam) ?? [];
      list.push(inv);
      map.set(cam, list);
    }
    return map;
  }, [intervals]);

  const cameras = camerasQuery.data ?? [];

  return (
    <>
      <ReportsTabs />
      <PageHeader
        title="Durations"
        subtitle="How long things last on each camera: empty desks, horses out, tables taken."
        date={pickedDate}
      >
        <CsvLink
          path="/api/v1/exports/intervals.csv"
          params={{
            from: day.from,
            to: day.to,
            kind: selectedKind || undefined,
            useCase: activeUseCase,
            cameraIds: selectedCamera !== "ALL" ? selectedCamera : undefined,
          }}
        />
      </PageHeader>


      <div className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {availableKinds.map((k) => (
          <KindTile
            key={k.kind}
            kind={k.kind}
            useCase={k.useCase}
            from={day.from}
            to={day.to}
            on={k.kind === selectedKind}
            onPick={() => setSelectedKind(k.kind)}
          />
        ))}
      </div>

      {/* Control bar */}
      <div className="mb-5 grid rounded-3xl border border-white/80 bg-white/[0.66] p-[18px] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] items-end grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="relative">
          <label className="mb-1.5 block text-[13px] font-extrabold text-ink">
            Interval kind
          </label>
          <select
            value={selectedKind}
            onChange={(e) => setSelectedKind(e.target.value)}
            className="w-full rounded-xl border border-ink/10 bg-white py-2.5 px-4 text-[13px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            {availableKinds.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
        </div>

        <div className="relative">
          <label className="mb-1.5 block text-[13px] font-extrabold text-ink">
            Camera
          </label>
          <select
            value={selectedCamera}
            onChange={(e) => setSelectedCamera(e.target.value)}
            className="w-full rounded-xl border border-ink/10 bg-white py-2.5 px-4 text-[13px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="ALL">All cameras</option>
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.id})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Visual Timeline Bar Chart per Camera */}
      <div className="mb-6">
        <Card
          title={`24-hour timeline: ${selectedKind}`}
          subtitle={`Each interval across the day (00:00–24:00 ${siteZoneLabel()})`}
        >
          {cameraTimelineMap.size > 0 ? (
            <div className="space-y-4">
              {/* Hour ruler */}
              <div className="flex justify-between border-b border-line pb-1 text-[10px] font-bold text-muted">
                <span>00:00</span>
                <span>04:00</span>
                <span>08:00</span>
                <span>12:00</span>
                <span>16:00</span>
                <span>20:00</span>
                <span>24:00 {siteZoneLabel()}</span>
              </div>

              {Array.from(cameraTimelineMap.entries()).map(([camName, invList]) => (
                <div key={camName} className="space-y-1">
                  <div className="text-xs font-bold text-ink flex items-center justify-between">
                    <span>{camName}</span>
                    <span className="text-[10px] text-muted">{invList.length} interval tercatat</span>
                  </div>

                  {/* 24-Hour Timeline Bar */}
                  <div className="relative h-6 w-full overflow-hidden rounded-xl bg-surface-2 border border-line/60">
                    {invList.map((inv) => {
                      const startT = Date.parse(inv.start);
                      const endT = inv.end ? Date.parse(inv.end) : dayEndMs;
                      const leftPct = Math.max(0, Math.min(100, ((startT - dayStartMs) / dayTotalMs) * 100));
                      const widthPct = Math.max(0.5, Math.min(100 - leftPct, ((endT - startT) / dayTotalMs) * 100));
                      const isOpen = inv.end === null;

                      return (
                        <div
                          key={inv.id}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          title={`${camName}: ${fmtLocalTime(inv.start)} - ${
                            inv.end ? fmtLocalTime(inv.end) : "Ongoing"
                          } (${inv.durationSec ? `${inv.durationSec}s` : "open"})`}
                          className={`absolute top-0 bottom-0 rounded-md transition hover:brightness-125 ${
                            isOpen ? "bg-warn animate-pulse" : "bg-forest"
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center text-xs font-bold text-muted">
              No {selectedKind} intervals on {pickedDate}.
            </div>
          )}
        </Card>
      </div>

      {/* Interval Records Table */}
      <Card
        title={`Intervals (${intervals.length})`}
        subtitle="Every interval with its duration and why it closed"
      >
        <Table
          head={[
            "Start",
            "End",
            "Duration",
            "Camera",
            "Subject / Target",
            "Status / close reason",
          ]}
          rows={intervals.map((inv) => [
            fmtLocalTime(inv.start),
            inv.end ? (
              fmtLocalTime(inv.end)
            ) : (
              <span key="open" className="font-bold text-gold-ink">
                Ongoing
              </span>
            ),
            inv.durationSec !== null && inv.durationSec !== undefined ? (
              <span key="dur" className="font-mono text-xs font-bold text-forest">
                {Math.floor(inv.durationSec / 60)}m {inv.durationSec % 60}s
              </span>
            ) : (
              <span key="dur" className="text-muted text-xs">—</span>
            ),
            inv.cameraName ?? inv.cameraId ?? "—",
            inv.subjectId ? (
              <span key="sub" className="text-xs font-bold text-ink">
                {inv.subjectId}
              </span>
            ) : (
              <span key="sub" className="text-muted text-xs">—</span>
            ),
            <span key="reason" className="text-xs font-semibold text-ink-2">
              {inv.endReason || (inv.end ? "Normal" : "Open")}
            </span>,
          ])}
          empty={
            intervalsQuery.isLoading
              ? "Loading intervals…"
              : intervals.length === 0
              ? `No intervals found on ${pickedDate}.`
              : undefined
          }
        />
      </Card>
    </>
  );
}
