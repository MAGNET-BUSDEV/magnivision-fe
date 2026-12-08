"use client";

import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast, type Role } from "@/auth/roles";
import { CUSTOM_REPORTS, reportHref } from "@/usecases/report-routes";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { NAV } from "./nav";
import { siteZoneLabel } from "@/lib/time";

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:flex-col lg:overflow-visible">
      {NAV.map(({ href, label, Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
              active ? "bg-lime text-forest" : "text-side-ink-2 hover:bg-white/10 hover:text-side-ink"
            }`}
          >
            <Icon aria-hidden className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const fmtPillDate = (d: string, today: string) => {
  const label = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${d}T00:00:00Z`),
  );
  return d === today ? `Today, ${label}` : label;
};

// Day picker that keeps the other query params (filters) in the URL: a glass pill with the date,
// the native date input laid over it, and small previous/next day buttons.
export function DatePicker({ date, today }: { date: string; today: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const href = (d: string) => {
    const p = new URLSearchParams(sp);
    if (d === today) p.delete("date");
    else p.set("date", d);
    const qs = p.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const arrow = "grid size-9 place-items-center rounded-[10px] text-ink-2 transition-colors hover:bg-white hover:text-accent";
  return (
    <div className="inline-flex h-11 items-center gap-0.5 rounded-[14px] border border-white/80 bg-white/[0.66] px-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)]">
      <Link href={href(addDays(date, -1))} className={arrow} aria-label="Previous day">
        <ChevronLeft aria-hidden className="size-4" />
      </Link>
      <label className="relative inline-flex h-9 cursor-pointer items-center gap-2 rounded-[10px] px-2 text-sm font-bold text-ink hover:bg-white">
        <CalendarDays aria-hidden className="size-[18px] text-ink-2" />
        <span className="whitespace-nowrap">{fmtPillDate(date, today)}</span>
        <ChevronDown aria-hidden className="size-4 text-muted" />
        <input
          type="date"
          aria-label="Date"
          value={date}
          max={today}
          onChange={(e) => e.target.value && router.push(href(e.target.value))}
          onClick={(e) => {
            try {
              (e.currentTarget as HTMLInputElement).showPicker?.();
            } catch {
              // the native picker may refuse; typing still works
            }
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      {date < today ? (
        <Link href={href(addDays(date, 1))} className={arrow} aria-label="Next day">
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      ) : (
        <span className={`${arrow} cursor-not-allowed opacity-35 hover:bg-transparent`} aria-hidden>
          <ChevronRight className="size-4" />
        </span>
      )}
      {date !== today && (
        <Link href={href(today)} className="h-9 rounded-[10px] bg-accent px-3 text-[13px] leading-9 font-extrabold text-white hover:bg-accent-hover">
          Today
        </Link>
      )}
    </div>
  );
}

const axis = { fontSize: 11, fill: "var(--muted)", fontWeight: 500 };
const tooltipStyle = {
  contentStyle: {
    background: "#1b1a2e",
    border: "1px solid rgba(195, 181, 245, 0.35)",
    borderRadius: 12,
    fontSize: 12,
    color: "#ffffff",
    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.3)",
    padding: "8px 12px",
  },
  labelStyle: { color: "#c3b5f5", fontWeight: "bold", marginBottom: "4px" },
  itemStyle: { color: "#ffffff", fontSize: "11px", fontWeight: "bold" },
  cursor: { fill: "rgba(110, 86, 207, 0.08)" },
};

function Legend({ series }: { series: { label: string; color: string }[] }) {
  if (series.length < 2) return null;
  return (
    <div className="mb-3 flex flex-wrap gap-4 text-xs font-semibold text-muted">
      {series.map((s) => (
        <span key={s.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
          {s.label}
        </span>
      ))}
    </div>
  );
}

// Fixed categorical order in Magnivision colors
const SERIES_COLORS = ["#6e56cf", "#93b4f5", "#f5a524", "#2563eb"];

// Soft rounded bars without grid lines (mockup style). With one series the busiest hour is drawn in solid violet.
export function HourlyBars({
  data,
  series,
  unit = "",
}: {
  data: Record<string, string | number>[];
  series: { key: string; label: string; color?: string }[];
  unit?: string;
}) {
  const s = series.map((x, i) => ({ ...x, color: x.color ?? SERIES_COLORS[i % SERIES_COLORS.length] }));
  const single = s.length === 1 ? s[0] : null;
  let peakIdx = -1;
  if (single) {
    let best = 0;
    data.forEach((row, i) => {
      const v = Number(row[single.key] ?? 0);
      if (v > best) {
        best = v;
        peakIdx = i;
      }
    });
  }
  return (
    <div>
      <Legend series={s} />
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 256 }}>
          <BarChart data={data} barGap={3} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id="mvPeak" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#b3a2f2" />
                <stop offset="100%" stopColor="#6e56cf" />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="hour"
              tick={{ ...axis, fontWeight: 700 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(h) => String(h).padStart(2, "0")}
            />
            <YAxis hide allowDecimals={false} />
            <Tooltip
              {...tooltipStyle}
              labelFormatter={(h) => `${h}:00–${h}:59 ${siteZoneLabel()}`}
              formatter={(v) => `${Math.round(Number(v) * 10) / 10}${unit}`}
            />
            {s.map((x) => (
              <Bar
                key={x.key}
                dataKey={x.key}
                name={x.label}
                fill={single ? "rgba(110, 86, 207, 0.16)" : x.color}
                maxBarSize={single ? 40 : 18}
                radius={[8, 8, 8, 8]}
                isAnimationActive={false}
              >
                {single && data.map((_, i) => <Cell key={i} fill={i === peakIdx ? "url(#mvPeak)" : "rgba(110, 86, 207, 0.16)"} />)}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function OccupancyChart({
  data,
  warning,
  max,
}: {
  data: { time: string; occupancy: number }[];
  warning: number;
  max: number;
}) {
  const top = Math.max(max, ...data.map((d) => d.occupancy)) + 5;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 256 }}>
        <AreaChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="safariGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#c3b5f5" stopOpacity={0.4} />
              <stop offset="95%" stopColor="#6e56cf" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 3" />
          <XAxis dataKey="time" tick={axis} tickLine={false} axisLine={{ stroke: "var(--axis)" }} minTickGap={32} />
          <YAxis tick={axis} tickLine={false} axisLine={false} domain={[0, top]} allowDecimals={false} />
          <Tooltip {...tooltipStyle} cursor={{ stroke: "var(--axis)" }} labelFormatter={(t) => `${t} ${siteZoneLabel()} (5-min peak)`} />
          <ReferenceLine
            y={warning}
            stroke="#f5a524"
            strokeDasharray="4 4"
            label={{ value: `Warning ${warning}`, position: "insideTopLeft", fontSize: 11, fill: "#7a4a00", fontWeight: 700 }}
          />
          <ReferenceLine
            y={max}
            stroke="#d92d20"
            strokeDasharray="4 4"
            label={{ value: `Max Limit ${max}`, position: "insideTopLeft", fontSize: 11, fill: "#d92d20", fontWeight: 700 }}
          />
          <Area
            type="monotone"
            dataKey="occupancy"
            name="Dining Guests"
            stroke="#6e56cf"
            strokeWidth={3}
            fill="url(#safariGradient)"
            dot={false}
            activeDot={{ r: 5, stroke: "#ffffff", strokeWidth: 2, fill: "#c3b5f5" }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const AREA_TABS = [
  { href: "/vehicles", label: "Gate", sub: "Vehicles in and out" },
  { href: "/cashier", label: "Counters", sub: "Cashier presence and queue" },
  { href: "/restaurant", label: "Food court", sub: "Occupancy and tables" },
  { href: "/rides", label: "Rides", sub: "Departures and returns" },
];
// Durations, metrics and the export history are tabs of Reports too (menu structure 7c: Analytics folded in).
const REPORT_EXTRA_TABS = [
  { href: "/intervals", label: "Durations", sub: "How long things last, per camera" },
  { href: "/metrics", label: "Metrics", sub: "Time series" },
  { href: "/exports", label: "Export history", sub: "PDF and CSV reports" },
];

// Tabs between sibling pages that share one menu item. Each tab is its existing route; the chosen date is kept.
type Tab = {
  href: string;
  label: string;
  sub: string;
  exact?: boolean;
  external?: boolean;
  /** Overrides the path match, for tabs that differ only by a query (e.g. ?view=map). */
  isActive?: (path: string, sp: URLSearchParams) => boolean;
  /** Small "S" marker: only superadmins see this tab. */
  superadminOnly?: boolean;
};

function SectionTabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const path = usePathname();
  const sp = useSearchParams();
  const date = sp.get("date");
  // On narrow screens the row scrolls: bring the current tab into view.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && nav && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2;
  }, [path]);
  return (
    <nav
      ref={navRef}
      aria-label={label}
      className="relative mb-5 flex max-w-full gap-1 self-start overflow-x-auto rounded-[14px] border border-white/80 bg-white/[0.58] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] [scrollbar-width:none] w-fit"
    >
      {tabs.map((t) => {
        const active = t.isActive ? t.isActive(path, new URLSearchParams(sp.toString())) : path === t.href || (!t.exact && path.startsWith(`${t.href}/`));
        if (t.external)
          return (
            <a
              key={t.href}
              href={t.href}
              target="_blank"
              rel="noopener noreferrer"
              title={t.sub}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[11px] px-3.5 text-sm font-bold whitespace-nowrap text-ink-2 transition-colors hover:bg-white"
            >
              {t.label}
              <ExternalLink aria-hidden className="size-3.5" />
            </a>
          );
        return (
          <Link
            key={t.href}
            href={date ? `${t.href}${t.href.includes("?") ? "&" : "?"}date=${encodeURIComponent(date)}` : t.href}
            aria-current={active ? "page" : undefined}
            title={t.sub}
            className={`inline-flex min-h-[38px] shrink-0 items-center rounded-[11px] px-3.5 text-sm whitespace-nowrap transition-colors ${
              active ? "bg-ink font-extrabold text-white" : "font-bold text-ink-2 hover:bg-white"
            }`}
          >
            {t.label}
            {t.superadminOnly && (
              <span
                title="Superadmin only"
                className={`ml-1.5 rounded-md px-1.5 text-[11px] font-extrabold ${active ? "bg-white/20 text-white" : "bg-violet-100 text-violet-800"}`}
              >
                S
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

// Reports: the four area pages, the generic report of every other licensed use case (/reports/<useCase>),
// then durations, metrics and the export history.
export function ReportsTabs() {
  const usecases = useUsecasesList({ query: { staleTime: 5 * 60_000 } });
  const generic: Tab[] = (usecases.data ?? [])
    .filter((u) => u.licensed !== false && u.assignable !== false && !CUSTOM_REPORTS[u.id])
    .map((u) => ({ href: reportHref(u.id), label: u.label, sub: u.description ?? "Use case report" }));
  return (
    <Suspense fallback={null}>
      <SectionTabs label="Reports" tabs={[...AREA_TABS, ...generic, ...REPORT_EXTRA_TABS]} />
    </Suspense>
  );
}

// Cameras: the live wall, the camera grid by area and the camera map (Areas with ?view=map).
const isMap = (path: string, sp: URLSearchParams) => path === "/operational" && sp.get("view") === "map";
const CAMERA_TABS: (Tab & { minRole?: Role })[] = [
  { href: "/live", label: "Live", sub: "Live feeds", isActive: (p, sp) => p === "/live" && sp.get("debug") !== "1" },
  { href: "/operational", label: "Areas", sub: "Cameras by area, with what their AI sees", isActive: (p, sp) => p === "/operational" && !isMap(p, sp) },
  { href: "/operational?view=map", label: "Map", sub: "Where each camera sits", isActive: isMap },
  {
    href: "/live?debug=1",
    label: "Debug",
    sub: "The engine's annotated stream, per use case",
    isActive: (p, sp) => p === "/live" && sp.get("debug") === "1",
    superadminOnly: true,
    minRole: "SUPERADMIN",
  },
];

export function CamerasTabs() {
  const { me } = useMe();
  const role = (me?.role ?? "USER") as Role;
  const tabs = CAMERA_TABS.filter((t) => !t.minRole || roleAtLeast(role, t.minRole));
  return (
    <Suspense fallback={null}>
      <SectionTabs label="Cameras" tabs={tabs} />
    </Suspense>
  );
}

// AI setup (MANAGER+): the camera list, stream health, the use case catalog and AI models.
const SETUP_TABS: Tab[] = [
  { href: "/config/cameras", label: "Cameras", sub: "Every camera and its use cases" },
  { href: "/config/camera-health", label: "Health & streams", sub: "Engine state, frames and restarts per camera" },
  { href: "/config/usecases", label: "Use case catalog", sub: "What the site is licensed to run" },
  { href: "/config/models", label: "AI models", sub: "Detection models" },
];

export function SetupTabs() {
  return (
    <Suspense fallback={null}>
      <SectionTabs label="AI setup" tabs={SETUP_TABS} />
    </Suspense>
  );
}

// Settings (MANAGER+): people, integrations (webhooks, token API, docs), logs and the site.
const SETTINGS_TABS: Tab[] = [
  { href: "/config/users", label: "People & roles", sub: "Accounts and roles" },
  {
    href: "/config/webhooks",
    label: "Integrations",
    sub: "Webhooks, API tokens and API docs",
    isActive: (p) => p.startsWith("/config/webhooks") || p.startsWith("/config/api-tokens"),
  },
  { href: "/system-log/audit", label: "Logs", sub: "Audit, sign-in history, system events", isActive: (p) => p.startsWith("/system-log") },
  { href: "/config/site", label: "Site", sub: "Branding, time zone and retention" },
];

export function SettingsTabs() {
  return (
    <Suspense fallback={null}>
      <SectionTabs label="Settings" tabs={SETTINGS_TABS} />
    </Suspense>
  );
}

const SYSTEM_LOG_TABS = [
  { href: "/system-log/audit", label: "Audit", sub: "Change trail" },
  { href: "/system-log/logins", label: "Sign-in history", sub: "Sign-in attempts" },
  { href: "/system-log/system-events", label: "System events", sub: "Engine reports" },
];

export function SystemLogTabs() {
  return (
    <Suspense fallback={null}>
      <SectionTabs label="System log" tabs={SYSTEM_LOG_TABS} />
    </Suspense>
  );
}

// Integrations: webhooks (MANAGER+), API tokens and the Swagger docs (SUPERADMIN), one sidebar item.
const INTEGRATION_TABS: (Tab & { minRole: Role })[] = [
  { href: "/config/webhooks", label: "Webhooks", sub: "Send events to other systems", minRole: "MANAGER" },
  { href: "/config/api-tokens", label: "Token API", sub: "Access keys for other systems", minRole: "SUPERADMIN", superadminOnly: true },
  { href: "/api/docs", label: "API docs", sub: "Swagger", minRole: "SUPERADMIN", external: true },
];

export function IntegrationTabs() {
  const { me } = useMe();
  const role = (me?.role ?? "USER") as Role;
  const tabs = INTEGRATION_TABS.filter((t) => roleAtLeast(role, t.minRole));
  if (tabs.length < 2) return null;
  return (
    <Suspense fallback={null}>
      <SectionTabs label="Integrations" tabs={tabs} />
    </Suspense>
  );
}

// The camera hub: zones/thresholds and settings of one camera are tabs (their existing routes).
export function CameraTabs({ id }: { id: string }) {
  const base = `/config/cameras/${encodeURIComponent(id)}`;
  return (
    <Suspense fallback={null}>
      <SectionTabs
        label="Camera hub"
        tabs={[
          { href: base, label: "Settings", sub: "Identity, stream, recording", exact: true },
          { href: `${base}/zones`, label: "Zones & thresholds", sub: "Detection areas and parameters" },
        ]}
      />
    </Suspense>
  );
}
