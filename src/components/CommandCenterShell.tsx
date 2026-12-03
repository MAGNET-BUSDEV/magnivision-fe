"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Bell, ChevronDown, ChevronsLeft, ChevronsRight, KeyRound, LogOut, Menu, Search, X } from "lucide-react";
import { SiteLogo, SiteName } from "./brand/SiteBrand";
import { NAV_SECTIONS, visibleNav, isNavActive, type Role } from "./nav";
import { useMe } from "@/auth/AuthProvider";
import { useAuthLogout } from "@/api/generated/auth/auth";
import { useStatus } from "@/live";
import { useSiteSettingsGet } from "@/api/generated/site-settings/site-settings";
import { useReportsEventStats } from "@/api/generated/reports/reports";
import { localDayRange } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { BackendBanner } from "./BackendBanner";
import { DiskBanner } from "./DiskBanner";
import { siteTimeZone, siteZoneLabel } from "@/lib/time";

const ROLE_LABEL: Record<string, string> = {
  USER: "Operator",
  MANAGER: "Manager",
  SUPERADMIN: "Superadmin",
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

// Clock in the site time zone, rendered client-side only so server and client markup match.
function useClock(): string | null {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => {
      const fmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: siteTimeZone(),
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      });
      setNow(`${fmt.format(new Date())} ${siteZoneLabel()}`);
    };
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// Live connection, cameras reporting and the site clock, as one glass pill in the top bar.
function LiveStatusPill() {
  const { cameras, paused } = useStatus();
  const clock = useClock();
  const all = Object.entries(cameras);
  const online = all.filter(([, c]) => c !== null).length;
  const waiting = all.length === 0 && !paused;

  const dot = paused ? "bg-warn" : waiting ? "bg-off" : "bg-good camera-pulse";
  const label = paused ? "Live data paused" : waiting ? "Connecting…" : "Live connected";
  const labelCls = paused ? "text-gold-ink" : waiting ? "text-muted" : "text-good-ink";

  return (
    <Link
      href="/live"
      role="status"
      className={`${GLASS} inline-flex h-11 min-w-0 items-center gap-2.5 rounded-[14px] px-3.5 text-[13px] transition-colors hover:bg-white/80`}
    >
      <span className={`size-2 shrink-0 rounded-full ${dot}`} />
      <span className={`font-bold whitespace-nowrap ${labelCls}`}>{label}</span>
      {all.length > 0 && (
        <span className="hidden whitespace-nowrap text-muted sm:inline">
          <span className="font-extrabold text-ink">
            {online} of {all.length}
          </span>{" "}
          cameras reporting
        </span>
      )}
      <span className="hidden font-mono text-xs whitespace-nowrap text-muted xl:inline" suppressHydrationWarning>
        {clock ?? ""}
      </span>
    </Link>
  );
}

// The glass surface used by the sidebar and the top-bar controls.
const GLASS =
  "border border-white/80 bg-white/[0.58] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] [-webkit-backdrop-filter:blur(20px)_saturate(150%)] [backdrop-filter:blur(20px)_saturate(150%)]";

// Critical events today, shown as the red count on the Events menu item.
function useCriticalToday(enabled: boolean): number {
  const today = useToday();
  const { data } = useReportsEventStats(
    { ...localDayRange(today), bucket: "day", groupBy: "severity" },
    { query: { enabled, refetchInterval: 60_000 } },
  );
  let n = 0;
  for (const r of data?.rows ?? []) {
    const sev = String(r.group?.["severity"] ?? "").toLowerCase();
    if (sev === "critical") n += r.count;
  }
  return n;
}

function UserMenu({
  name,
  role,
  onLogout,
  loggingOut,
}: {
  name?: string;
  role?: string;
  onLogout: () => void;
  loggingOut: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${GLASS} flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl py-[3px] pr-3 pl-[3px] text-left`}
      >
        <span className="grid size-[38px] shrink-0 place-items-center rounded-xl bg-accent text-[13px] font-black text-white">
          {name ? initials(name) : "…"}
        </span>
        <span className="hidden min-w-0 flex-col sm:flex">
          <span className="max-w-[160px] truncate text-sm leading-tight font-extrabold">{name ?? "Loading account…"}</span>
          {role && <span className="text-xs leading-tight text-muted">{ROLE_LABEL[role] ?? role}</span>}
        </span>
        <ChevronDown aria-hidden className="size-4 text-muted" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute top-[calc(100%+8px)] right-0 z-50 w-56 overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-[0_16px_40px_rgba(27,26,46,0.14)]"
        >
          <Link
            role="menuitem"
            href="/account/password"
            onClick={() => setOpen(false)}
            className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-bold text-ink hover:bg-violet-50"
          >
            <KeyRound aria-hidden className="size-4 text-muted" /> My account
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={onLogout}
            disabled={loggingOut}
            className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left text-sm font-bold text-ink hover:bg-violet-50 disabled:opacity-50"
          >
            <LogOut aria-hidden className="size-4 text-muted" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function CommandCenterShell({
  children,
}: {
  children: ReactNode;
  showLogout?: boolean;
}) {
  const path = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { me } = useMe();
  const logoutMutation = useAuthLogout();
  // Same query SiteZoneGate already made: served from cache, used for the site name in the switcher.
  const onLogin = path === "/login";
  const { data: site } = useSiteSettingsGet({ query: { enabled: !!me && !onLogin } });
  const criticalToday = useCriticalToday(!!me && !onLogin);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch {
      // ignore
    }
    queryClient.clear();
    router.replace("/login");
  };

  // The login screen has its own full-page layout: no menu before signing in.
  if (onLogin) {
    return <>{children}</>;
  }

  const currentRole = (me?.role as Role) || "USER";
  const sections = visibleNav(NAV_SECTIONS, currentRole);
  const siteName = site?.siteName || "This site";

  return (
    <div className="flex min-h-screen gap-5 text-ink selection:bg-violet-200 selection:text-ink lg:p-4">
      {/* Mobile drawer backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[rgba(27,26,46,0.35)] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}

      {/* ── Sidebar: a floating glass panel on desktop (collapsible), a drawer on mobile ── */}
      <aside
        className={`${GLASS} fixed inset-y-0 left-0 z-50 flex flex-col text-ink transition-[width,transform] duration-300 ease-in-out max-lg:overflow-y-auto max-lg:overscroll-contain lg:static lg:h-auto lg:self-start lg:rounded-[26px] [@media(min-width:1024px)_and_(min-height:740px)]:sticky [@media(min-width:1024px)_and_(min-height:740px)]:top-4 ${
          collapsed ? "lg:w-[84px]" : "lg:w-[252px]"
        } ${mobileOpen ? "w-[min(280px,85vw)] translate-x-0 bg-white/95" : "w-[min(280px,85vw)] -translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand */}
        <div className={`flex shrink-0 items-center gap-3 pt-4 pb-3 ${collapsed ? "justify-center px-3" : "pr-3 pl-5"}`}>
          <Link href="/" className="flex min-w-0 flex-1 items-center gap-3" title="Home" onClick={() => setMobileOpen(false)}>
            <SiteLogo size={40} className="rounded-[12px]" />
            {!collapsed && <SiteName className="text-[17px] leading-tight" />}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="grid size-10 place-items-center rounded-xl text-muted hover:bg-white/80 lg:hidden"
            aria-label="Close menu"
          >
            <X className="size-4" />
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="hidden size-8 place-items-center rounded-lg text-muted hover:bg-white/80 hover:text-ink lg:grid"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <ChevronsLeft className="size-4" />
            </button>
          )}
        </div>

        <nav aria-label="Main navigation" className="flex-1 px-3 pb-1">
          {sections.map((sec) => (
            <div key={sec.title || "main"} className="flex flex-col gap-0.5">
              {sec.title && !collapsed && <div className="px-3.5 pt-2.5 pb-0.5 text-xs font-bold text-muted">{sec.title}</div>}
              {sec.title && collapsed && <div className="mx-auto my-1.5 h-px w-8 bg-line" />}
              {sec.items.map((item) => {
                const { href, label, sub, Icon, external } = item;
                const active = isNavActive(item, path);
                const badge = href === "/events" && criticalToday > 0 ? criticalToday : null;
                const className = `group relative flex min-h-10 items-center gap-3 rounded-[12px] text-[15px] lg:min-h-9 lg:text-[14.5px] whitespace-nowrap transition-colors ${
                  collapsed ? "justify-center px-0" : "px-3.5"
                } ${
                  active
                    ? "bg-accent font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)]"
                    : "font-semibold text-ink-2 hover:bg-white/70"
                }`;
                const content = (
                  <>
                    <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.8} />
                    {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                    {badge !== null && (
                      <span
                        aria-label={`${badge} critical today`}
                        className={`grid h-[22px] min-w-[22px] place-items-center rounded-full bg-crit px-[7px] text-[11px] font-black text-white ${
                          collapsed ? "absolute top-0.5 right-2" : "ml-auto"
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </>
                );
                const title = collapsed ? `${label}${sub ? ` · ${sub}` : ""}` : sub;
                if (external) {
                  return (
                    <a key={href} href={href} target="_blank" rel="noopener noreferrer" title={title} className={className}>
                      {content}
                    </a>
                  );
                }
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    title={title}
                    className={className}
                  >
                    {content}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Site switcher: one site today; switching between sites is on the roadmap. */}
        <div className={`shrink-0 p-3 pt-2 ${collapsed ? "flex flex-col items-center gap-2" : ""}`}>
          {collapsed ? (
            <>
              <span
                title={`${siteName} · switching sites is coming soon`}
                className="grid size-11 place-items-center rounded-xl bg-violet-100 text-[13px] font-black text-accent"
              >
                {initials(siteName)}
              </span>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="hidden size-9 place-items-center rounded-lg text-muted hover:bg-white/80 lg:grid"
                aria-label="Expand sidebar"
                title="Expand sidebar"
              >
                <ChevronsRight className="size-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled
              title="Switching sites is coming soon"
              className="flex w-full cursor-not-allowed items-center gap-3 rounded-2xl border border-ink/[0.06] bg-white/60 p-2.5 text-left"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-violet-100 text-[13px] font-black text-accent">
                {initials(siteName)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-extrabold text-ink">{siteName}</span>
                <span className="text-xs text-muted">Switch site · soon</span>
              </span>
              <ArrowLeftRight aria-hidden className="size-4 shrink-0 text-muted" />
            </button>
          )}
        </div>
      </aside>

      {/* ── Main column ── */}
      <div className="flex min-w-0 flex-1 flex-col px-4 pt-4 pb-8 sm:px-6 lg:px-1 lg:pt-1">
        <header className="mb-5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className={`${GLASS} grid size-11 shrink-0 place-items-center rounded-[14px] text-ink lg:hidden`}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="flex min-w-0 flex-1 justify-start">
            <LiveStatusPill />
          </div>
          {/* Global search is on the roadmap: shown, but not usable yet. */}
          <div
            aria-disabled="true"
            title="Search is coming soon"
            className={`${GLASS} hidden h-11 w-[280px] shrink cursor-not-allowed items-center gap-2 rounded-[14px] px-3.5 text-sm font-semibold text-muted md:flex`}
          >
            <Search aria-hidden className="size-[18px] shrink-0" />
            <span className="flex-1 truncate">Search cameras, events, people</span>
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">Soon</span>
          </div>
          <Link
            href="/events"
            aria-label={criticalToday ? `Events, ${criticalToday} critical today` : "Events"}
            className={`${GLASS} relative grid size-11 shrink-0 place-items-center rounded-[14px] text-ink`}
          >
            <Bell aria-hidden className="size-5" strokeWidth={1.8} />
            {criticalToday > 0 && (
              <span className="absolute top-2.5 right-[11px] size-2 rounded-full bg-crit shadow-[0_0_0_2px_#fff]" />
            )}
          </Link>
          <UserMenu name={me?.name} role={me?.role} onLogout={handleLogout} loggingOut={logoutMutation.isPending} />
        </header>

        <main className="w-full min-w-0 flex-1">
          <DiskBanner />
          <BackendBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
