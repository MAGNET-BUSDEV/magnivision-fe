"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Camera, Settings2, WifiOff } from "lucide-react";
import { useEventsList } from "@/api/generated/events/events";
import { useReportsEventStats } from "@/api/generated/reports/reports";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import type { EventRowDto } from "@/api/generated/magniVisionAPI.schemas";
import { useStatus } from "@/live";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { GLASS_SURFACE, PageHeader } from "@/components/ui";
import { EvidenceButton } from "@/components/EvidenceButton";
import { BookmarkButton } from "@/features/bookmarks/BookmarkButton";
import { LivePausedBadge } from "@/components/LivePausedBadge";
import { firstConfigError } from "@/lib/camera-usecases";
import { fmtLocalTime, localDayRange, localHour, siteZoneLabel } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { useNow } from "@/lib/useNow";
import { fmtNum } from "@/lib/util";
import { describeEvent, groupByHour, isAlert } from "./activity";
import { SystemHealthStrip } from "./SystemHealthStrip";

const PAGE = 50;
const MAX_ROWS = 200;
/** How long a warning or critical event counts as happening now. */
const OPEN_MIN = 15;
type Show = "all" | "problems";
type Level = "crit" | "warn" | "info";

const hm = (iso: string) => fmtLocalTime(iso).slice(0, 5);
const levelOf = (severity: string): Level => (/critical/i.test(severity) ? "crit" : /warning/i.test(severity) ? "warn" : "info");

const LEVEL = {
  crit: { label: "Critical", card: "border-crit bg-[#FFF3F2]", badge: "bg-crit-bg text-crit-ink", dot: "bg-crit", ink: "text-crit-ink" },
  warn: { label: "Warning", card: "border-warn bg-[#FFF8EE]", badge: "bg-warn-bg text-gold-ink", dot: "bg-warn", ink: "text-gold-ink" },
  info: { label: "Info", card: "", badge: "", dot: "bg-ink/20", ink: "text-muted" },
} as const;

function LevelBadge({ level }: { level: "crit" | "warn" }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap ${LEVEL[level].badge}`}>
      <AlertTriangle aria-hidden className="size-3.5" />
      {LEVEL[level].label}
    </span>
  );
}

const ago = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

type Need = {
  key: string;
  level: "crit" | "warn";
  title: string;
  detail: string;
  since: string | null;
  href: string;
  action: string;
  snapshotUrl?: string | null;
  placeholder?: { Icon: typeof Camera; text: string };
};

// Overview for the person on shift: what needs them now, then a short list of what happened today.
export function ActivityOverview({ date: picked }: { date?: string }) {
  const today = useToday();
  const date = picked ?? today;
  const isToday = date === today;
  const day = localDayRange(date);
  const now = useNow();

  const camerasQuery = useCamerasList();
  const { cameras: liveStatus } = useStatus();
  const { me } = useMe();
  // A rejected config is for the people who can fix zones (MANAGER+); operators don't see it in Needs you now.
  const canFixZones = roleAtLeast(me?.role ?? "USER", "MANAGER");
  const cameras = useMemo(() => camerasQuery.data ?? [], [camerasQuery.data]);

  const [show, setShow] = useState<Show>("all");
  const [limit, setLimit] = useState(PAGE);
  // Rows newer than this stay behind the "new" button. While paused, the button hides too.
  const [shownUntil, setShownUntil] = useState(() => new Date().toISOString());
  const [paused, setPaused] = useState(false);

  const eventsQuery = useEventsList({ ...day, limit, ...(show === "problems" ? { severity: "warning,critical" } : {}) });
  // Problems of the last minutes for "Needs you now", whatever the list below shows.
  const recentQuery = useEventsList({ ...day, limit: 20, severity: "warning,critical" });
  const totalsQuery = useReportsEventStats({ ...day, bucket: "day", groupBy: "severity" });

  const all = eventsQuery.data?.rows ?? [];
  const fresh = isToday ? all.filter((r) => r.time > shownUntil) : [];
  const rows = isToday ? all.filter((r) => r.time <= shownUntil) : all;
  const groups = groupByHour(rows, localHour, now);

  let total = 0;
  let alerts = 0;
  for (const r of totalsQuery.data?.rows ?? []) {
    total += r.count;
    if (isAlert(String(r.group?.severity ?? ""))) alerts += r.count;
  }

  const enabled = cameras.filter((c) => c.enabled);
  const reporting = enabled.filter((c) => liveStatus[c.id]).length;

  // Needs you now: warning and critical events of the last minutes, cameras that stopped, and (for managers) rejected configs.
  const needs: Need[] = [];
  if (isToday) {
    const seen = new Set<string>();
    for (const e of recentQuery.data?.rows ?? []) {
      if (now - new Date(e.time).getTime() > OPEN_MIN * 60_000) continue;
      // one card per camera and type: the newest one
      const k = `${e.cameraId}|${e.type}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const lv = levelOf(e.severity);
      if (lv === "info") continue;
      const d = describeEvent(e);
      needs.push({
        key: `e-${e.id}`,
        level: lv,
        title: d.title,
        detail: [e.cameraName ?? e.cameraId, d.detail].filter(Boolean).join(" · "),
        since: e.time,
        href: e.cameraId ? `/operational/${encodeURIComponent(e.cameraId)}` : "/events",
        action: "Open",
        snapshotUrl: e.snapshotUrl,
      });
    }
    for (const c of enabled) {
      const s = liveStatus[c.id];
      const href = `/operational/${encodeURIComponent(c.id)}`;
      if (!s) needs.push({ key: `o-${c.id}`, level: "crit", title: `${c.name} stopped reporting`, detail: c.area ?? c.id, since: null, href, action: "Check", placeholder: { Icon: WifiOff, text: "No video" } });
      else if (s.state !== "RUNNING")
        needs.push({ key: `w-${c.id}`, level: "warn", title: `${c.name} is reconnecting`, detail: `${c.area ?? c.id} · ${s.fps.toFixed(1)} fps`, since: null, href, action: "Check", placeholder: { Icon: WifiOff, text: "Reconnecting" } });
      const err = firstConfigError(s);
      if (err && canFixZones)
        needs.push({ key: `c-${c.id}`, level: "warn", title: `${c.name}: config rejected`, detail: err, since: null, href: `/config/cameras/${encodeURIComponent(c.id)}/zones`, action: "Fix zones", placeholder: { Icon: Settings2, text: "Config" } });
    }
    needs.sort((a, b) => (a.level === b.level ? 0 : a.level === "crit" ? -1 : 1));
  }
  const shown = needs.slice(0, 3);

  const subtitle = isToday
    ? `${needs.length ? `${needs.length} need${needs.length === 1 ? "s" : ""} you now` : "Nothing needs you now"} · ${fmtNum(alerts)} alerts · ${totalsQuery.isLoading ? "…" : fmtNum(total)} activities · ${reporting} of ${enabled.length} cameras reporting`
    : `${fmtNum(alerts)} alerts · ${totalsQuery.isLoading ? "…" : fmtNum(total)} activities on this day`;

  return (
    <>
      <PageHeader title={isToday ? "Today" : "Overview"} subtitle={subtitle} date={date}>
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

      {me?.role === "SUPERADMIN" && <SystemHealthStrip />}

      {isToday && (
        <section aria-labelledby="needs-h" className={`${GLASS_SURFACE} mb-5 rounded-3xl p-4 sm:p-[22px]`}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="needs-h" className="text-[20px] font-extrabold tracking-[-0.02em] text-ink sm:text-[22px]">
              Needs you now
            </h2>
            <Link href="/events" className="text-sm font-extrabold whitespace-nowrap text-accent hover:underline">
              {needs.length > shown.length ? `All problems (${needs.length})` : "All problems"}
            </Link>
          </div>
          {shown.length === 0 ? (
            <p className="rounded-2xl bg-good-bg px-4 py-5 text-[15px] font-bold text-good-ink">All clear. Nothing needs you right now.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((n) => (
                <NeedCard key={n.key} n={n} now={now} />
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="activity-h" className={`${GLASS_SURFACE} min-w-0 overflow-hidden rounded-3xl`}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-[18px] pb-3 sm:px-[22px]">
          <h2 id="activity-h" className="text-[20px] font-extrabold tracking-[-0.02em] text-ink sm:text-[22px]">
            {isToday ? "What happened today" : "What happened"}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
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
            <div role="group" aria-label="Show" className="inline-flex gap-0.5 rounded-[14px] bg-white/70 p-1">
              {(
                [
                  ["all", "All"],
                  ["problems", "Problems only"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={show === k}
                  onClick={() => {
                    setShow(k);
                    setLimit(PAGE);
                  }}
                  className={`min-h-9 shrink-0 cursor-pointer rounded-[10px] px-3.5 text-[13.5px] whitespace-nowrap ${show === k ? "bg-ink font-extrabold text-white" : "font-bold text-ink-2 hover:bg-white"}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
        {eventsQuery.isLoading ? (
          <p className="border-t border-ink/[0.07] px-5 py-12 text-center text-sm text-muted">Loading activity…</p>
        ) : eventsQuery.isError ? (
          <p className="border-t border-ink/[0.07] px-5 py-12 text-center text-sm text-crit-ink">Couldn&apos;t load the activity. It retries on its own.</p>
        ) : rows.length === 0 ? (
          <p className="border-t border-ink/[0.07] px-5 py-12 text-center text-sm text-muted">
            {fresh.length ? "New activity is waiting above." : `Nothing caught ${isToday ? "yet today" : `on ${date}`}${show === "problems" ? " that needs attention" : ""}.`}
          </p>
        ) : (
          <ul>
            {groups.map((g) => (
              <li key={g.label}>
                <p className="border-t border-ink/[0.07] px-4 pt-3.5 pb-1 text-xs font-extrabold text-muted sm:px-[22px]">{g.label}</p>
                <ul className="px-2 pb-1 sm:px-3.5">
                  {g.rows.map((e) => (
                    <ActivityRow key={e.id} e={e} date={date} />
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        {eventsQuery.data?.nextCursor && limit < MAX_ROWS && (
          <div className="flex justify-center border-t border-ink/[0.07] px-5 py-3.5">
            <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="min-h-11 cursor-pointer text-sm font-extrabold text-accent hover:underline">
              Show earlier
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
    </>
  );
}

function NeedCard({ n, now }: { n: Need; now: number }) {
  const L = LEVEL[n.level];
  const P = n.placeholder;
  return (
    <li className={`flex min-w-0 flex-col gap-3 rounded-[22px] border-2 p-3 ${L.card}`}>
      <Link href={n.href} aria-hidden tabIndex={-1} className="relative block h-[150px] overflow-hidden rounded-[14px] bg-[linear-gradient(160deg,#3a3550,#1b1a2e)]">
        {n.snapshotUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a session-protected JPEG from the API, nothing to optimize
          <img src={n.snapshotUrl} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <span className="grid size-full place-items-center text-[13px] font-bold text-white/70">
            <span className="flex flex-col items-center gap-1.5">
              {P ? <P.Icon className="size-5" /> : <Camera className="size-5" />}
              {P?.text ?? "No photo"}
            </span>
          </span>
        )}
      </Link>
      <div className="flex flex-col gap-1 px-1">
        <span className="flex items-center justify-between gap-2">
          <LevelBadge level={n.level} />
          {n.since && <span className={`font-mono text-[13px] font-bold ${L.ink}`}>for {ago(now - new Date(n.since).getTime())}</span>}
        </span>
        <span className="text-[18px] leading-snug font-extrabold tracking-[-0.01em] text-ink">{n.title}</span>
        <span className="truncate text-sm text-ink-2">{n.detail}</span>
      </div>
      <div className="px-1 pb-1">
        <Link
          href={n.href}
          className="inline-flex min-h-11 items-center rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_22px_rgba(110,86,207,0.28)] hover:brightness-105"
        >
          {n.action}
        </Link>
      </div>
    </li>
  );
}

function ActivityRow({ e, date }: { e: EventRowDto; date: string }) {
  const { title, detail } = describeEvent(e);
  const lv = levelOf(e.severity);
  const problem = lv !== "info";
  const cam = e.cameraName ?? e.cameraId ?? "Camera";
  const evTitle = `${cam} · ${date} ${fmtLocalTime(e.time)} ${siteZoneLabel()}`;
  const hasEvidence = Boolean(e.snapshotUrl || e.clipUrl);
  return (
    <li className="grid grid-cols-[48px_12px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-accent/[0.04] sm:grid-cols-[56px_12px_minmax(0,1fr)_96px_80px] sm:gap-3.5">
      <span className="font-mono text-[13px] text-muted sm:text-sm">{hm(e.time)}</span>
      <span aria-hidden className={`size-3 rounded-full ${LEVEL[lv].dot}`} />
      <span className="flex min-w-0 flex-col">
        <span className={`text-[15px] leading-snug text-ink ${problem ? "font-extrabold" : "font-semibold"}`}>{title}</span>
        <span className="truncate text-[13px] text-muted">
          {cam}
          {detail ? ` · ${detail}` : ""}
          {problem && <span className={`font-extrabold sm:hidden ${LEVEL[lv].ink}`}> · {LEVEL[lv].label}</span>}
        </span>
      </span>
      <span className={`hidden text-right text-[13px] font-extrabold sm:block ${LEVEL[lv].ink}`}>{problem ? LEVEL[lv].label : ""}</span>
      <span className="flex items-center justify-end gap-1">
        {hasEvidence && <EvidenceButton snapshotUrl={e.snapshotUrl} clipUrl={e.clipUrl} eventId={e.id} evidence={e.evidence} title={evTitle} variant="icon" />}
        <BookmarkButton eventId={e.id} bookmarked={Boolean(e.bookmarked)} />
      </span>
    </li>
  );
}
