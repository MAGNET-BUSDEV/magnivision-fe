"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Activity as ActivityIcon, AlertTriangle, Banknote, Car, Settings2, Target, Utensils, WifiOff } from "lucide-react";
import { useEventsList } from "@/api/generated/events/events";
import { useReportsEventStats } from "@/api/generated/reports/reports";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import type { CameraViewDto, EventRowDto } from "@/api/generated/magniVisionAPI.schemas";
import type { CameraStatus } from "@/contract/web";
import { useStatus } from "@/live";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { Badge, GLASS_SURFACE, PageHeader, SeverityBadge, type Tone } from "@/components/ui";
import { EvidenceButton } from "@/components/EvidenceButton";
import { LivePausedBadge } from "@/components/LivePausedBadge";
import { cameraUseCases, firstConfigError, readUseCaseLive } from "@/lib/camera-usecases";
import { fmtLocalTime, localDayRange, localHour, siteZoneLabel } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { useNow } from "@/lib/useNow";
import { fmtNum } from "@/lib/util";
import { summaryValues } from "@/usecases/_generic/summary";
import { describeEvent, groupByHour, isAlert } from "./activity";

const PAGE = 50;
const MAX_ROWS = 200;
type Kind = "all" | "alerts" | "counts" | "status";

const UC_ICON: Record<string, typeof Car> = {
  vehicle_gate: Car,
  cashier_presence: Banknote,
  restaurant_counter: Utensils,
  restaurant_table: Utensils,
  horse_riding: Target,
};

const hm = (iso: string) => fmtLocalTime(iso).slice(0, 5);

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "crit" }) {
  return (
    <div className={`${GLASS_SURFACE} flex min-w-0 flex-col gap-1 rounded-[20px] px-[18px] py-4`}>
      <span className="text-[13px] font-bold text-muted">{label}</span>
      <span className={`truncate text-[26px] font-extrabold tracking-[-0.02em] tabular-nums ${tone === "crit" ? "text-crit-ink" : "text-ink"}`}>{value}</span>
      <span className="truncate text-[12.5px] text-muted">{sub}</span>
    </div>
  );
}

function camState(cam: CameraViewDto, s: CameraStatus | null | undefined): { tone: Tone; label: string } {
  if (!cam.enabled) return { tone: "off", label: "Inactive" };
  if (!s) return { tone: "off", label: "Offline" };
  if (s.state !== "RUNNING") return { tone: "warn", label: "Reconnecting" };
  if (firstConfigError(s)) return { tone: "warn", label: "Config rejected" };
  return { tone: "good", label: "Live" };
}

function Spark({ values, alert }: { values: number[]; alert: boolean }) {
  const max = Math.max(1, ...values);
  return (
    <svg aria-hidden width={values.length * 9} height="28" viewBox={`0 0 ${values.length * 9} 28`} className="shrink-0">
      {values.map((v, i) => {
        const h = Math.max(2, Math.round((v / max) * 26));
        return <rect key={i} x={i * 9} y={28 - h} width="6" height={h} rx="2" className={alert ? "fill-crit" : "fill-accent"} opacity={i === values.length - 1 ? 1 : 0.35} />;
      })}
    </svg>
  );
}

// Overview: what the cameras caught, newest first. New rows wait behind a "Show" button so the list never jumps.
export function ActivityOverview({ date: picked }: { date?: string }) {
  const today = useToday();
  const date = picked ?? today;
  const isToday = date === today;
  const day = localDayRange(date);
  const now = useNow();

  const camerasQuery = useCamerasList();
  const catalogQuery = useUsecasesList();
  const { cameras: liveStatus } = useStatus();
  const { me } = useMe();
  // A rejected config is for the people who can fix zones (MANAGER+); operators don't see it in Needs attention.
  const canFixZones = roleAtLeast(me?.role ?? "USER", "MANAGER");
  const cameras = useMemo(() => camerasQuery.data ?? [], [camerasQuery.data]);
  const catalog = catalogQuery.data ?? [];
  const ucLabel = (id: string | null | undefined) => (id ? (catalog.find((u) => u.id === id)?.label ?? id) : "Camera");
  const camById = useMemo(() => new Map(cameras.map((c) => [c.id, c])), [cameras]);

  const [kind, setKind] = useState<Kind>("all");
  const [area, setArea] = useState("");
  const [useCase, setUseCase] = useState("");
  const [limit, setLimit] = useState(PAGE);
  // Rows newer than this stay behind the "new" button. While paused, the button hides too.
  const [shownUntil, setShownUntil] = useState(() => new Date().toISOString());
  const [paused, setPaused] = useState(false);

  const areas = [...new Set(cameras.map((c) => c.area).filter((a): a is string => Boolean(a)))].sort();
  const areaCamIds = area ? cameras.filter((c) => c.area === area).map((c) => c.id) : [];

  const eventsQuery = useEventsList({
    ...day,
    limit,
    ...(kind === "alerts" ? { severity: "warning,critical" } : {}),
    // Counts: the routine (info) events; status changes: what the engine says about cameras (the `system` use case).
    ...(kind === "counts" ? { severity: "info" } : {}),
    ...(kind === "status" ? { useCase: "system" } : {}),
    ...(areaCamIds.length ? { cameraIds: areaCamIds.join(",") } : {}),
    ...(useCase && kind !== "status" ? { useCase } : {}),
  });
  const totalsQuery = useReportsEventStats({ ...day, bucket: "day", groupBy: "severity" });
  const perCamQuery = useReportsEventStats({ ...day, bucket: "hour", groupBy: "camera" });

  const all = eventsQuery.data?.rows ?? [];
  const fresh = isToday ? all.filter((r) => r.time > shownUntil) : [];
  const rows = isToday ? all.filter((r) => r.time <= shownUntil) : all;
  const groups = groupByHour(rows, localHour, now);

  // Totals for the day.
  let total = 0;
  let alerts = 0;
  for (const r of totalsQuery.data?.rows ?? []) {
    total += r.count;
    if (isAlert(String(r.group?.severity ?? ""))) alerts += r.count;
  }
  const perCam = new Map<string, Map<string, number>>();
  for (const r of perCamQuery.data?.rows ?? []) {
    const id = String(r.group?.camera ?? "");
    if (!id) continue;
    const m = perCam.get(id) ?? new Map<string, number>();
    m.set(r.bucketStart, (m.get(r.bucketStart) ?? 0) + r.count);
    perCam.set(id, m);
  }
  const camTotals = [...perCam.entries()].map(([id, m]) => [id, [...m.values()].reduce((a, b) => a + b, 0)] as const).sort((a, b) => b[1] - a[1]);
  const busiest = camTotals[0];
  const allHours = [...new Set((perCamQuery.data?.rows ?? []).map((r) => r.bucketStart))].sort();
  const hours = allHours.slice(-6);
  // Quietest hour: the hour with the fewest activities among the hours that saw any.
  const perHour = new Map<string, number>();
  for (const r of perCamQuery.data?.rows ?? []) perHour.set(r.bucketStart, (perHour.get(r.bucketStart) ?? 0) + r.count);
  const quietest = [...perHour.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0];

  const enabled = cameras.filter((c) => c.enabled);
  const reporting = enabled.filter((c) => liveStatus[c.id]).length;

  // Needs attention: cameras that stopped, configs the engine refused, and critical events of the last 15 minutes.
  const attention: { key: string; tone: Tone; Icon: typeof Car; title: string; detail: string; href: string; action: string }[] = [];
  if (isToday) {
    for (const e of all.filter((r) => /critical/i.test(r.severity) && now - new Date(r.time).getTime() < 15 * 60_000).slice(0, 3)) {
      attention.push({
        key: `e-${e.id}`,
        tone: "crit",
        Icon: AlertTriangle,
        title: `${describeEvent(e).title} · ${e.cameraName ?? e.cameraId ?? ""}`,
        detail: `at ${hm(e.time)}`,
        href: e.cameraId ? `/operational/${encodeURIComponent(e.cameraId)}` : "/events",
        action: "Open",
      });
    }
  }
  for (const c of enabled) {
    const s = liveStatus[c.id];
    if (!s) attention.push({ key: `o-${c.id}`, tone: "off", Icon: WifiOff, title: `${c.name} is not reporting`, detail: c.area ?? c.id, href: `/operational/${encodeURIComponent(c.id)}`, action: "Check" });
    else if (s.state !== "RUNNING")
      attention.push({ key: `w-${c.id}`, tone: "warn", Icon: WifiOff, title: `${c.name} is reconnecting`, detail: `${s.fps.toFixed(1)} fps`, href: `/operational/${encodeURIComponent(c.id)}`, action: "Check" });
    const err = firstConfigError(s);
    if (err && canFixZones)
      attention.push({ key: `c-${c.id}`, tone: "warn", Icon: Settings2, title: `${c.name}: config rejected`, detail: err, href: `/config/cameras/${encodeURIComponent(c.id)}/zones`, action: "Fix zones" });
  }

  const attnCrit = attention.filter((a) => a.tone === "crit").length;
  const attnWarn = attention.length - attnCrit;

  const camRows = enabled
    .map((c) => ({ cam: c, st: camState(c, liveStatus[c.id]) }))
    .sort((a, b) => (a.st.tone === "good" ? 1 : 0) - (b.st.tone === "good" ? 1 : 0));

  // Needs attention: in the side column on wide screens, above the feed on phones and tablets (mockup US-Ringkasan).
  const attentionCard = (hid: string) => (
  <section aria-labelledby={hid} className={`${GLASS_SURFACE} rounded-3xl p-5`}>
    <h2 id={hid} className="mb-1 text-lg font-extrabold text-ink">
      Needs attention
    </h2>
    {attention.length === 0 ? (
      <p className="py-3 text-sm text-muted">Nothing right now. Every camera is reporting.</p>
    ) : (
      <ul>
        {attention.slice(0, 6).map((a) => (
          <li key={a.key} className="flex items-start gap-2.5 border-t border-ink/[0.07] py-2.5 first:border-t-0">
            <a.Icon aria-hidden className={`mt-0.5 size-[18px] shrink-0 ${a.tone === "crit" ? "text-crit" : a.tone === "warn" ? "text-gold-ink" : "text-muted"}`} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-extrabold text-ink">{a.title}</span>
              <span className="truncate text-[12.5px] text-muted">{a.detail}</span>
            </span>
            <Link href={a.href} className="shrink-0 text-[13px] font-extrabold whitespace-nowrap text-accent hover:underline">
              {a.action}
            </Link>
          </li>
        ))}
      </ul>
    )}
  </section>
  );

  const selectCls = "min-h-11 rounded-[14px] border border-white/80 bg-white/[0.66] px-3 text-[13.5px] font-extrabold text-ink";

  return (
    <>
      <PageHeader title="Overview" subtitle="What the cameras caught, newest first. New activity appears here as it happens." date={date}>
        {isToday && (
          <button
            type="button"
            aria-pressed={paused}
            onClick={() => {
              if (paused) setShownUntil(new Date().toISOString());
              setPaused((p) => !p);
            }}
            className={`${GLASS_SURFACE} inline-flex min-h-11 cursor-pointer items-center rounded-[14px] px-4 text-sm font-extrabold whitespace-nowrap text-ink hover:bg-white`}
          >
            {paused ? "Resume updates" : "Pause updates"}
          </button>
        )}
      </PageHeader>

      <div className="mb-5 xl:hidden">{attentionCard("attn-h-top")}</div>

      <div className="mb-5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Kpi label={isToday ? "Activities today" : "Activities"} value={totalsQuery.isLoading ? "…" : fmtNum(total)} sub={`Across ${enabled.length} cameras`} />
        <Kpi
          label="Need attention"
          value={fmtNum(attention.length)}
          sub={attention.length ? `${attnCrit} critical, ${attnWarn} warning${attnWarn === 1 ? "" : "s"}` : `${fmtNum(alerts)} alerts today, none open`}
          tone={attnCrit ? "crit" : undefined}
        />
        <Kpi
          label="Busiest camera"
          value={busiest ? (camById.get(busiest[0])?.name ?? busiest[0]) : "—"}
          sub={busiest ? `${fmtNum(busiest[1])} activities` : "No activity yet"}
        />
        <Kpi
          label="Quietest hour"
          value={quietest ? `${localHour(quietest[0])}:00` : "—"}
          sub={quietest ? `${fmtNum(quietest[1])} activities · ${reporting} of ${enabled.length} cameras reporting` : `${reporting} of ${enabled.length} cameras reporting`}
        />
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <div role="group" aria-label="Activity type" className={`${GLASS_SURFACE} inline-flex max-w-full gap-0.5 overflow-x-auto rounded-[14px] p-1 [scrollbar-width:none]`}>
          {(
            [
              ["all", "All"],
              ["alerts", "Alerts"],
              ["counts", "Counts"],
              ["status", "Status changes"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => {
                setKind(k);
                setLimit(PAGE);
              }}
              className={`min-h-9 shrink-0 cursor-pointer rounded-[10px] px-3.5 text-[13.5px] whitespace-nowrap ${kind === k ? "bg-ink font-extrabold text-white" : "font-bold text-ink-2 hover:bg-white"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <label className="inline-flex items-center gap-2 text-[13px] font-bold text-muted">
          Area
          <select value={area} onChange={(e) => setArea(e.target.value)} className={selectCls}>
            <option value="">All areas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-2 text-[13px] font-bold text-muted">
          Use case
          <select value={useCase} onChange={(e) => setUseCase(e.target.value)} className={selectCls}>
            <option value="">All use cases</option>
            {catalog.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="activity-h" className={`${GLASS_SURFACE} min-w-0 overflow-hidden rounded-3xl`}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-[18px] pb-3">
            <h2 id="activity-h" className="text-lg font-extrabold text-ink">
              Activity
            </h2>
            <div className="flex items-center gap-2">
              <LivePausedBadge />
              {paused && <span className="text-[13px] font-bold text-muted">Paused</span>}
              {fresh.length > 0 && !paused && (
                <button
                  type="button"
                  onClick={() => setShownUntil(new Date().toISOString())}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full bg-[#ECE8FB] px-3.5 text-[13px] font-extrabold text-[#4A3896] hover:brightness-95"
                >
                  <span aria-hidden className="size-[7px] rounded-full bg-accent" />
                  {fresh.length} new · Show
                </button>
              )}
            </div>
          </div>
          {eventsQuery.isLoading ? (
            <p className="border-t border-ink/[0.07] px-5 py-12 text-center text-sm text-muted">Loading activity…</p>
          ) : eventsQuery.isError ? (
            <p className="border-t border-ink/[0.07] px-5 py-12 text-center text-sm text-crit-ink">Couldn&apos;t load the activity. It retries on its own.</p>
          ) : rows.length === 0 ? (
            <p className="border-t border-ink/[0.07] px-5 py-12 text-center text-sm text-muted">
              {fresh.length ? "New activity is waiting above." : `Nothing caught ${isToday ? "yet today" : `on ${date}`}${kind === "alerts" ? " that needs attention" : ""}.`}
            </p>
          ) : (
            <ul>
              {groups.map((g) => (
                <li key={g.label}>
                  <p className="border-t border-ink/[0.07] px-5 pt-3.5 pb-1.5 text-xs font-extrabold text-muted">{g.label}</p>
                  <ul>
                    {g.rows.map((e) => (
                      <ActivityRow key={e.id} e={e} ucLabel={ucLabel(e.useCase)} date={date} />
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
          {eventsQuery.data?.nextCursor && limit < MAX_ROWS && (
            <div className="flex justify-center border-t border-ink/[0.07] px-5 py-3.5">
              <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="min-h-11 cursor-pointer text-sm font-extrabold text-accent hover:underline">
                Load earlier activity
              </button>
            </div>
          )}
          {eventsQuery.data?.nextCursor && limit >= MAX_ROWS && (
            <div className="flex justify-center border-t border-ink/[0.07] px-5 py-3.5">
              <Link href="/events" className="min-h-11 text-sm leading-[44px] font-extrabold text-accent hover:underline">
                See all in Events
              </Link>
            </div>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <div className="hidden xl:block">{attentionCard("attn-h")}</div>

          <section aria-labelledby="cams-h" className={`${GLASS_SURFACE} min-w-0 overflow-hidden rounded-3xl`}>
            <div className="flex items-baseline justify-between px-5 pt-[18px] pb-2.5">
              <h2 id="cams-h" className="text-lg font-extrabold text-ink">
                Cameras now
              </h2>
              <Link href="/operational" className="text-[13px] font-extrabold text-accent hover:underline">
                All cameras
              </Link>
            </div>
            {camerasQuery.isLoading ? (
              <p className="border-t border-ink/[0.07] px-5 py-6 text-sm text-muted">Loading cameras…</p>
            ) : (
              <ul>
                {camRows.slice(0, 8).map(({ cam, st }) => {
                  const uc = cameraUseCases(cam, true)[0];
                  const vals = uc ? summaryValues(catalog.find((u) => u.id === uc.useCase), readUseCaseLive(liveStatus[cam.id], uc.useCase)).slice(0, 2) : [];
                  const line = vals.length ? vals.map((v) => `${v.label} ${v.text}`).join(" · ") : uc ? ucLabel(uc.useCase) : "No use case";
                  const counts = hours.map((h) => perCam.get(cam.id)?.get(h) ?? 0);
                  return (
                    <li key={cam.id} className="flex items-center gap-3 border-t border-ink/[0.07] px-5 py-2.5">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <Link href={`/operational/${encodeURIComponent(cam.id)}`} className="truncate text-sm font-extrabold text-ink hover:underline">
                          {cam.name}
                        </Link>
                        <span className="truncate text-[12.5px] text-muted">{line}</span>
                      </span>
                      {counts.length > 1 && <Spark values={counts} alert={st.tone === "crit"} />}
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
            {hours.length > 1 && <p className="px-5 pt-1 pb-4 text-xs text-muted">Bars: activity per hour, last {hours.length} hours.</p>}
          </section>
        </div>
      </div>
    </>
  );
}

function ActivityRow({ e, ucLabel, date }: { e: EventRowDto; ucLabel: string; date: string }) {
  const { title, detail } = describeEvent(e);
  const Icon = (e.useCase && UC_ICON[e.useCase]) || ActivityIcon;
  const crit = /critical/i.test(e.severity);
  const warn = /warning/i.test(e.severity);
  const iconCls = crit ? "bg-crit-bg text-crit-ink" : warn ? "bg-warn-bg text-gold-ink" : "bg-[#ECE8FB] text-accent";
  const cam = e.cameraName ?? e.cameraId ?? "Camera";
  const evTitle = `${cam} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`;
  const hasEvidence = Boolean(e.snapshotUrl || e.clipUrl);
  return (
    <li className="flex items-center gap-3.5 border-t border-ink/[0.07] px-5 py-3 transition-colors hover:bg-accent/[0.04]">
      <span className="w-11 shrink-0 font-mono text-[13px] text-muted">{hm(e.time)}</span>
      <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-[11px] ${iconCls}`}>
        <Icon className="size-[18px]" />
      </span>
      {hasEvidence && (
        <span className="hidden sm:block">
          <EvidenceButton snapshotUrl={e.snapshotUrl} clipUrl={e.clipUrl} eventId={e.id} evidence={e.evidence} title={evTitle} variant="feed" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-extrabold text-ink">{title}</span>
          {(crit || warn) && <SeverityBadge severity={e.severity} />}
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-lg bg-ink/[0.06] px-2 py-0.5 text-xs font-bold text-ink-2">{cam}</span>
          <span className="rounded-lg bg-ink/[0.06] px-2 py-0.5 text-xs font-bold text-ink-2">{ucLabel}</span>
          {detail && <span className="text-[13px] text-muted">{detail}</span>}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {/* Critical rows lead with the clip; on phones (no thumbnail) every row with evidence gets the button. */}
        {hasEvidence && (
          <span className={crit ? "" : "sm:hidden"}>
            <EvidenceButton snapshotUrl={e.snapshotUrl} clipUrl={e.clipUrl} eventId={e.id} evidence={e.evidence} title={evTitle} variant="clip" />
          </span>
        )}
        {e.cameraId && (!crit || !hasEvidence) && (
          <Link href={`/operational/${encodeURIComponent(e.cameraId)}`} className="text-[13px] font-extrabold whitespace-nowrap text-accent hover:underline">
            Open camera
          </Link>
        )}
      </span>
    </li>
  );
}
