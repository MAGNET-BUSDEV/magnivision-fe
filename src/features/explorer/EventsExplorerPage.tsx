"use client";

import { useState, useMemo, useRef, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, RefreshCw, Video } from "lucide-react";
import { useReportsEventStats } from "@/api/generated/reports/reports";
import { useEventsList } from "@/api/generated/events/events";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { BTN_PRIMARY, BTN_SECONDARY, GLASS_SURFACE, PageHeader, Segmented, SeverityBadge } from "@/components/ui";
import { CsvLink } from "@/components/CsvLink";
import { EvidenceButton } from "@/components/EvidenceButton";
import { BookmarkButton } from "@/features/bookmarks/BookmarkButton";
import { fmtLocalTime, localDayRange, siteZoneLabel } from "@/lib/time";
import { fmtNum } from "@/lib/util";
import { useToday } from "@/lib/useToday";
import type { EventRowDto } from "@/api/generated/magniVisionAPI.schemas";

export function EventsExplorerPage({ date: picked }: { date?: string } = {}) {
  const today = useToday();
  const pickedDate = picked ?? today;
  const day = localDayRange(pickedDate);

  const usecasesQuery = useUsecasesList();
  const camerasQuery = useCamerasList();

  // Filters state
  const [selectedUseCase, setSelectedUseCase] = useState<string>("ALL");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedCamera, setSelectedCamera] = useState<string>("ALL");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("ALL");

  // Accumulated rows and cursor pagination
  const [accumulatedRows, setAccumulatedRows] = useState<EventRowDto[]>([]);
  const [cursor, setCursor] = useState<string | undefined>(undefined);

  const queryParams = useMemo(() => {
    return {
      from: day.from,
      to: day.to,
      useCase: selectedUseCase !== "ALL" ? selectedUseCase : undefined,
      types: selectedType !== "ALL" ? selectedType : undefined,
      cameraIds: selectedCamera !== "ALL" ? selectedCamera : undefined,
      severity: selectedSeverity !== "ALL" ? selectedSeverity : undefined,
      cursor,
      limit: 100,
    };
  }, [day.from, day.to, selectedUseCase, selectedType, selectedCamera, selectedSeverity, cursor]);

  const eventsQuery = useEventsList(queryParams);

  // Available event types based on selected useCase
  const availableTypes = useMemo(() => {
    const list: Array<{ type: string; useCaseLabel: string }> = [];
    for (const uc of usecasesQuery.data ?? []) {
      if (selectedUseCase === "ALL" || selectedUseCase === uc.id) {
        for (const ev of uc.events ?? []) {
          list.push({ type: ev.type, useCaseLabel: uc.label });
        }
      }
    }
    return list;
  }, [usecasesQuery.data, selectedUseCase]);

  // Handle loading more
  const handleLoadMore = () => {
    if (eventsQuery.data?.nextCursor) {
      if (eventsQuery.data?.rows) {
        const newRows = eventsQuery.data.rows;
        setAccumulatedRows((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const toAdd = newRows.filter((r) => !existingIds.has(r.id));
          return [...prev, ...toAdd];
        });
      }
      setCursor(eventsQuery.data.nextCursor);
    }
  };

  // Reset pagination when filters change
  const handleFilterChange = (setter: (v: string) => void, val: string) => {
    setter(val);
    setCursor(undefined);
    setAccumulatedRows([]);
  };

  // Merge rows when new page arrives
  const displayRows = useMemo(() => {
    const currentRows = eventsQuery.data?.rows ?? [];
    if (!cursor) {
      return currentRows;
    }
    const existingIds = new Set(accumulatedRows.map((r) => r.id));
    const merged = [...accumulatedRows];
    for (const r of currentRows) {
      if (!existingIds.has(r.id)) {
        merged.push(r);
      }
    }
    return merged;
  }, [eventsQuery.data?.rows, cursor, accumulatedRows]);

  const usecaseMap = new Map((usecasesQuery.data ?? []).map((u) => [u.id, u.label]));
  const router = useRouter();
  const listRef = useRef<HTMLDivElement>(null);

  // Selected row for the detail panel (defaults to the first row).
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = displayRows.find((r) => r.id === selectedId) ?? displayRows[0] ?? null;

  // Quick filters only set the filters above; nothing is stored.
  const resetTo = (useCase: string, severity: string) => {
    setSelectedUseCase(useCase);
    setSelectedType("ALL");
    setSelectedCamera("ALL");
    setSelectedSeverity(severity);
    setCursor(undefined);
    setAccumulatedRows([]);
  };
  // Counts per severity for the day, shown on the quick filters (Alerts stands in for "Open" until events have a status).
  const sevStats = useReportsEventStats({ ...day, bucket: "day", groupBy: "severity" });
  const sevCount = (re: RegExp) =>
    (sevStats.data?.rows ?? []).filter((r) => re.test(String(r.group?.severity ?? ""))).reduce((a, r) => a + r.count, 0);
  const counts = { alerts: sevCount(/^(warning|critical)$/i), critical: sevCount(/^critical$/i), all: sevCount(/./) };
  const quick = [
    { t: "Alerts", uc: "ALL", sev: "warning,critical", n: counts.alerts },
    { t: "Critical", uc: "ALL", sev: "critical", n: counts.critical },
    { t: "All events", uc: "ALL", sev: "ALL", n: counts.all },
    ...(usecasesQuery.data ?? []).map((u) => ({ t: u.label, uc: u.id, sev: "ALL", n: undefined as number | undefined })),
  ];
  const isQuickOn = (q: { uc: string; sev: string }) =>
    selectedUseCase === q.uc && selectedSeverity === q.sev && selectedType === "ALL" && selectedCamera === "ALL";

  const subtitle = [
    selectedUseCase !== "ALL" ? usecaseMap.get(selectedUseCase) ?? selectedUseCase : "All areas",
    pickedDate === today ? "today" : pickedDate,
    eventsQuery.isLoading ? "loading…" : `${fmtNum(displayRows.length)}${eventsQuery.data?.nextCursor ? "+" : ""} events`,
  ].join(" · ");

  const selectCls =
    "h-[42px] w-auto max-w-full cursor-pointer appearance-none rounded-xl border px-3.5 text-[13px] font-extrabold focus:outline-none focus:ring-2 focus:ring-accent/30";
  const pill = (on: boolean) =>
    on ? `${selectCls} border-transparent bg-ink text-white` : `${selectCls} border-ink/[0.06] bg-white/[0.65] text-ink`;

  // Quick filters as one segmented control (the use case filters also stay in the selects).
  const quickValue = quick.find(isQuickOn)?.t ?? "";

  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!selected) return;
    const i = displayRows.findIndex((r) => r.id === selected.id);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = displayRows[Math.min(displayRows.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))];
      if (next) {
        setSelectedId(next.id);
        listRef.current?.querySelector<HTMLElement>(`[data-row="${next.id}"]`)?.focus();
      }
    } else if (e.key === "Enter" && selected.cameraId) {
      router.push(`/live?cam=${encodeURIComponent(selected.cameraId)}`);
    }
  };

  return (
    <>
      <PageHeader title="Events" subtitle={`Everything the cameras flagged. Pick an event to see the evidence. ${subtitle}.`} date={pickedDate}>
        <CsvLink
          path="/api/v1/exports/events.csv"
          params={{
            from: day.from,
            to: day.to,
            useCase: selectedUseCase !== "ALL" ? selectedUseCase : undefined,
            types: selectedType !== "ALL" ? selectedType : undefined,
            cameraIds: selectedCamera !== "ALL" ? selectedCamera : undefined,
            severity: selectedSeverity !== "ALL" ? selectedSeverity : undefined,
          }}
        />
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented
          label="Quick filters"
          value={quickValue}
          onChange={(t) => {
            const q = quick.find((x) => x.t === t);
            if (q) resetTo(q.uc, q.sev);
          }}
          options={quick.slice(0, 3).map((q) => ({
            value: q.t,
            label: sevStats.data ? (
              <>
                {q.t} <span className="tabular-nums opacity-70">{fmtNum(q.n ?? 0)}</span>
              </>
            ) : (
              q.t
            ),
          }))}
        />
        <select
          value={selectedUseCase}
          onChange={(e) => {
            handleFilterChange(setSelectedUseCase, e.target.value);
            setSelectedType("ALL");
          }}
          aria-label="Filter by use case"
          className={pill(selectedUseCase !== "ALL")}
        >
          <option value="ALL">Area: all</option>
          {(usecasesQuery.data ?? []).map((uc) => (
            <option key={uc.id} value={uc.id}>
              Area: {uc.label}
            </option>
          ))}
        </select>
        <select
          value={selectedSeverity}
          onChange={(e) => handleFilterChange(setSelectedSeverity, e.target.value)}
          aria-label="Filter by severity"
          className={pill(selectedSeverity !== "ALL")}
        >
          <option value="ALL">Severity: all</option>
          <option value="info">Severity: Info</option>
          <option value="warning">Severity: Warning</option>
          <option value="critical">Severity: Critical</option>
          <option value="warning,critical">Severity: Warnings and criticals</option>
        </select>
        <select
          value={selectedCamera}
          onChange={(e) => handleFilterChange(setSelectedCamera, e.target.value)}
          aria-label="Filter by camera"
          className={pill(selectedCamera !== "ALL")}
        >
          <option value="ALL">Cameras: all</option>
          {(camerasQuery.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              Camera: {c.name}
            </option>
          ))}
        </select>
        <select
          value={selectedType}
          onChange={(e) => handleFilterChange(setSelectedType, e.target.value)}
          aria-label="Filter by event type"
          className={pill(selectedType !== "ALL")}
        >
          <option value="ALL">Type: all</option>
          {availableTypes.map((t) => (
            <option key={t.type} value={t.type}>
              Type: {t.type.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,512px)]">
        {/* List */}
        <section aria-label="Event list" className={`${GLASS_SURFACE} flex min-w-0 flex-col gap-3 rounded-3xl p-[18px] sm:p-[22px]`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold tracking-[-0.01em]">
              {eventsQuery.isLoading ? "Events" : `${fmtNum(displayRows.length)}${eventsQuery.data?.nextCursor ? "+" : ""} events`}
            </h2>
            {eventsQuery.data?.nextCursor && (
              <button
                type="button"
                disabled={eventsQuery.isFetching}
                onClick={handleLoadMore}
                className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-extrabold text-accent hover:underline disabled:opacity-50"
              >
                <RefreshCw aria-hidden className={`size-3.5 ${eventsQuery.isFetching ? "animate-spin" : ""}`} />
                {eventsQuery.isFetching ? "Loading…" : "Load the next 100"}
              </button>
            )}
          </div>
          {eventsQuery.isLoading ? (
            <p className="py-10 text-center text-sm text-muted">Loading events…</p>
          ) : displayRows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">No events match the filters on {pickedDate}.</p>
          ) : (
            <div ref={listRef} role="listbox" aria-label="Events" onKeyDown={onListKey} className="flex flex-col gap-0.5">
              {displayRows.map((e) => {
                const on = selected?.id === e.id;
                return (
                  <div
                    key={e.id}
                    data-row={e.id}
                    role="option"
                    aria-selected={on}
                    tabIndex={on ? 0 : -1}
                    onClick={() => setSelectedId(e.id)}
                    className={`flex cursor-pointer items-center gap-3.5 rounded-[14px] px-3.5 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-violet-200 ${
                      on ? "bg-violet-50 shadow-[inset_3px_0_0_var(--accent)]" : "hover:bg-accent/[0.06]"
                    }`}
                  >
                    <span className="w-12 shrink-0 text-[15px] text-ink-2 tabular-nums">{fmtLocalTime(e.time).slice(0, 5)}</span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-extrabold capitalize">{e.type.replace(/_/g, " ")}</span>
                      <span className="truncate text-[13px] text-ink-2">
                        {e.cameraName ?? e.cameraId ?? "—"}, {usecaseMap.get(e.useCase) ?? e.useCase}
                      </span>
                    </span>
                    <SeverityBadge severity={e.severity} />
                  </div>
                );
              })}
            </div>
          )}
          {displayRows.length > 0 && (
            <span className="hidden text-xs text-muted lg:block">Use the up and down arrows to move, Enter to open the camera.</span>
          )}
        </section>

        {/* Detail */}
        <aside aria-label="Event details" className={`${GLASS_SURFACE} min-w-0 rounded-3xl p-[18px] sm:p-[22px] xl:sticky xl:top-4`}>
          {selected ? (
            <EventDetail key={selected.id} event={selected} usecaseLabel={usecaseMap.get(selected.useCase)} date={pickedDate} />
          ) : (
            <p className="text-sm text-muted">Pick an event to see its details.</p>
          )}
        </aside>
      </div>
    </>
  );
}

function EventDetail({ event: e, usecaseLabel, date }: { event: EventRowDto; usecaseLabel?: string; date: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const entries = Object.entries(e.data ?? {});
  const cam = e.cameraName ?? e.cameraId ?? "CCTV";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-start gap-2">
        <SeverityBadge severity={e.severity} />
        <h2 className="text-2xl leading-tight font-extrabold tracking-[-0.02em] capitalize">{e.type.replace(/_/g, " ")}</h2>
        <span className="text-[15px] text-ink-2">
          {cam}, {date}, {fmtLocalTime(e.time)} {siteZoneLabel()}
        </span>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-[18px] bg-[linear-gradient(160deg,#34314f_0%,#1b1a2e_100%)]">
        {e.snapshotUrl && !imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element -- a session-protected JPEG from the API
          <img src={e.snapshotUrl} alt={`Snapshot ${cam}`} onError={() => setImgFailed(true)} className="size-full object-cover" />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-sm font-semibold text-[#c9cbe0]">No photo</span>
        )}
      </div>
      {entries.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5">
          {entries.map(([k, v]) => (
            <div key={k} className="flex min-w-0 flex-col gap-1 rounded-2xl border border-ink/[0.06] bg-white/80 p-3.5">
              <span className="truncate text-sm font-bold text-ink-2">{k}</span>
              <span className="truncate text-xl font-extrabold">{typeof v === "object" ? JSON.stringify(v) : String(v)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        {e.cameraId && (
          <Link href={`/live?cam=${encodeURIComponent(e.cameraId)}`} className={BTN_PRIMARY}>
            <Video aria-hidden className="size-[18px]" /> Open camera
          </Link>
        )}
        <button type="button" disabled title="Marking events is coming soon" className={BTN_SECONDARY}>
          <Check aria-hidden className="size-[18px]" /> Mark resolved
        </button>
        <button type="button" disabled title="Marking events is coming soon" className="min-h-11 cursor-not-allowed px-2 text-sm font-extrabold text-ink-2 opacity-60">
          False alarm
        </button>
      </div>
      <span className="-mt-2 text-xs font-semibold text-muted">Resolve and false alarm are coming soon.</span>
      <div className="flex items-center gap-2.5">
        <EvidenceButton snapshotUrl={e.snapshotUrl} clipUrl={e.clipUrl} eventId={e.id} evidence={e.evidence} title={`${cam} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`} />
        <span className="text-sm font-bold text-ink-2">Photo and clip evidence</span>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <BookmarkButton eventId={e.id} bookmarked={Boolean(e.bookmarked)} variant="button" />
        <span className="text-sm text-muted">Only you see your bookmarks.</span>
      </div>
      <details className="group text-sm">
        <summary className="cursor-pointer list-none text-[15px] font-extrabold text-ink">
          <span className="inline-block transition-transform group-open:rotate-90">▸</span> Technical data
        </summary>
        <div className="mt-2 flex flex-col gap-1.5 text-[13px]">
          <Row k="Use case" v={usecaseLabel ?? e.useCase} />
          <Row k="Type" v={e.type} mono />
          <Row k="Config version" v={e.configVersion != null ? `v${e.configVersion}` : "—"} mono />
          <Row k="Event ID" v={e.id} mono />
        </div>
      </details>
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{k}</span>
      <span className={`truncate text-right ${mono ? "font-mono text-xs" : "font-semibold"}`}>{v}</span>
    </div>
  );
}
