"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ThemeMenuItem, ThemeToggle } from "./ThemeToggle";
import { Bell, ChevronDown, ChevronsLeft, ChevronsRight, KeyRound, LogOut, Menu, Search, X } from "lucide-react";
import { SiteLogo, SiteName } from "./brand/SiteBrand";
import { MagnivisionMark, MagnivisionWordmark } from "./brand/MagnivisionMark";
import { NAV_SECTIONS, CONSOLE_SECTIONS, visibleNav, isNavActive, isConsolePath, type Role } from "./nav";
import { SiteSwitcher } from "./SiteSwitcher";
import { useConsoleSites } from "@/features/console/useConsoleSites";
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
// Phones: the site's logo and name with a one-line live status, in place of the status pill (mockup US-*).
function MobileBrand({ siteName }: { siteName: string }) {
  const { cameras, paused } = useStatus();
  const all = Object.entries(cameras);
  const online = all.filter(([, c]) => c !== null).length;
  const waiting = all.length === 0 && !paused;
  return (
    <Link href="/" className="flex min-w-0 items-center gap-2.5 sm:hidden">
      <SiteLogo size={36} className="shrink-0 rounded-[11px]" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-[15px] font-extrabold text-ink">{siteName}</span>
        <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${paused ? "text-gold-ink" : waiting ? "text-muted" : "text-good-ink"}`}>
          <span className={`size-[7px] rounded-full ${paused ? "bg-warn" : waiting ? "bg-off" : "bg-good"}`} />
          {paused ? "Live data paused" : waiting ? "Connecting…" : `Live · ${online} of ${all.length} cameras`}
        </span>
      </span>
    </Link>
  );
}

// Console top bar: how many client sites are down and cameras reporting across connected sites.
function ConsoleStatusPill() {
  const { sites } = useConsoleSites();
  const clock = useClock();
  const live = sites.filter((s) => s.connected);
  const down = live.filter((s) => s.health === "down").length;
  const help = live.filter((s) => s.health === "degraded").length;
  const cams = live.reduce((a, s) => a + s.camerasTotal, 0);
  const on = live.reduce((a, s) => a + s.camerasOnline, 0);
  const tone = down ? ["bg-crit", "text-crit-ink"] : help ? ["bg-warn", "text-gold-ink"] : ["bg-good", "text-good-ink"];
  const label = down ? `${down} site down` : help ? `${help} site${help > 1 ? "s" : ""} degraded` : "All connected sites OK";
  return (
    <Link href="/console" role="status" className={`${GLASS} inline-flex h-11 min-w-0 items-center gap-2.5 rounded-[14px] px-3.5 text-[13px] transition-colors hover:bg-white/80`}>
      <span className={`size-2 shrink-0 rounded-full ${tone[0]}`} />
      <span className={`font-bold whitespace-nowrap ${tone[1]}`}>{label}</span>
      <span className="hidden whitespace-nowrap text-muted sm:inline">
        · <span className="font-extrabold text-ink">{on} of {cams}</span> cameras reporting across clients
      </span>
      <span className="hidden font-mono text-xs whitespace-nowrap text-muted xl:inline" suppressHydrationWarning>
        {clock ?? ""}
      </span>
    </Link>
  );
}

// Superadmin (Magnet staff) inside a client site: who they are acting as, and the way back to the console.
function SupportBanner() {
  const siteName = useConsoleSites().current.name;
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] bg-ink px-3.5 py-2.5 text-sm text-white">
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-violet-300" />
      <span className="min-w-0 flex-1">
        You are in <b>{siteName}</b> as Magnet support. Every change is written to this site&apos;s{" "}
        <Link href="/system-log/audit" className="font-bold text-violet-200 underline-offset-2 hover:underline">
          audit log
        </Link>
        .
      </span>
      <Link href="/console" className="font-extrabold whitespace-nowrap text-violet-200 hover:text-white">
        Back to console
      </Link>
    </div>
  );
}

// Superadmin brand: the Magnivision mark and wordmark, with the context under it.
function MagnetBrand({ tag, collapsed }: { tag: string; collapsed?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <MagnivisionMark size={40} className="shrink-0" />
      {!collapsed && (
        <span className="flex min-w-0 flex-col">
          <MagnivisionWordmark className="text-[19px] leading-tight" />
          <span className="truncate text-xs font-bold text-muted">{tag}</span>
        </span>
      )}
    </span>
  );
}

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
          <ThemeMenuItem className="sm:hidden" />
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
  // Superadmin is Magnet staff: the console (all client sites) and a site switcher at the bottom of the sidebar.
  const superadmin = currentRole === "SUPERADMIN";
  const inConsole = superadmin && isConsolePath(path);
  const sections = visibleNav(inConsole ? CONSOLE_SECTIONS : NAV_SECTIONS, currentRole);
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
        className={`${GLASS} fixed inset-y-0 left-0 z-50 flex flex-col text-ink transition-[width,transform] duration-300 ease-in-out max-lg:overflow-y-auto max-lg:overscroll-contain lg:sticky lg:top-4 lg:bottom-auto lg:h-[calc(100dvh-2rem)] lg:rounded-[26px] ${
          collapsed ? "lg:w-[84px]" : "lg:w-[252px]"
        } ${mobileOpen ? "w-[min(280px,85vw)] translate-x-0 bg-white/95" : "w-[min(280px,85vw)] -translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand */}
        <div className={`flex shrink-0 items-center gap-3 pt-4 pb-3 ${collapsed ? "justify-center px-3" : "pr-3 pl-5"}`}>
          <Link href={inConsole ? "/console" : "/"} className="flex min-w-0 flex-1 items-center gap-3" title="Home" onClick={() => setMobileOpen(false)}>
            {superadmin ? (
              <MagnetBrand tag={inConsole ? "Console · Magnet" : "Magnet support"} collapsed={collapsed} />
            ) : (
              <>
                <SiteLogo size={40} className="rounded-[12px]" />
                {!collapsed && <SiteName className="text-[17px] leading-tight" />}
              </>
            )}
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

        <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 pb-1">
          {sections.map((sec) => (
            <div key={sec.title || "main"} className="flex flex-col gap-1.5">
              {sec.title && !collapsed && <div className="px-3.5 pt-2 pb-1 text-xs font-bold text-muted">{sec.title}</div>}
              {sec.title && collapsed && <div className="mx-auto my-2 h-px w-8 bg-line" />}
              {sec.items.map((item) => {
                const { href, label, sub, Icon, external, soon } = item;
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
                if (soon) {
                  return (
                    <span key={href} aria-disabled="true" title={collapsed ? `${label} · coming soon` : "Coming soon"} className={`${className} cursor-not-allowed opacity-60 hover:bg-transparent`}>
                      <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.8} />
                      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                      {!collapsed && <span className="ml-auto rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">Soon</span>}
                    </span>
                  );
                }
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

        {/* Superadmin: the site switcher pinned to the bottom (Console or a client site). */}
        {superadmin && <SiteSwitcher inConsole={inConsole} collapsed={collapsed} onNavigate={() => setMobileOpen(false)} />}

        {/* Collapsed: the expand button sits at the bottom. */}
        {collapsed && (
          <div className="flex shrink-0 justify-center p-3 pt-2">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="hidden size-9 place-items-center rounded-lg text-muted hover:bg-white/80 lg:grid"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <ChevronsRight className="size-4" />
            </button>
          </div>
        )}
      </aside>

      {/* ── Main column ── */}
      <div className={`flex min-w-0 flex-1 flex-col px-4 pt-4 sm:px-6 lg:px-1 lg:pt-1 lg:pb-8 ${inConsole ? "pb-8" : "pb-28"}`}>
        <header className="mb-5 flex items-center gap-2.5">
          {/* On phones the bottom bar holds the four monitoring menus; the drawer is for Manage (MANAGER+). */}
          {(sections.length > 2 || inConsole) && (
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className={`${GLASS} grid size-11 shrink-0 place-items-center rounded-[14px] text-ink lg:hidden`}
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </button>
          )}
          <div className="flex min-w-0 flex-1 justify-start">
            {inConsole ? (
              <>
                <Link href="/console" className="flex min-w-0 sm:hidden">
                  <MagnetBrand tag="Console · Magnet" />
                </Link>
                <span className="hidden min-w-0 sm:contents">
                  <ConsoleStatusPill />
                </span>
              </>
            ) : (
              <>
                <MobileBrand siteName={siteName} />
                <span className="hidden min-w-0 sm:contents">
                  <LiveStatusPill />
                </span>
              </>
            )}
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
          <ThemeToggle className={`${GLASS} hidden sm:grid`} />
          {!inConsole && (
          <Link
            href="/events"
            aria-label={criticalToday ? `Events, ${criticalToday} critical today` : "Events"}
            className={`${GLASS} relative grid size-11 shrink-0 place-items-center rounded-[14px] text-ink`}
          >
            <Bell aria-hidden className="size-5" strokeWidth={1.8} />
            {criticalToday > 0 && (
              <span className="absolute top-2.5 right-[11px] size-2 rounded-full bg-crit shadow-[0_0_0_2px_#fff] dark:shadow-[0_0_0_2px_#121218]" />
            )}
          </Link>
          )}
          <UserMenu name={me?.name} role={me?.role} onLogout={handleLogout} loggingOut={logoutMutation.isPending} />
        </header>

        <main className="w-full min-w-0 flex-1">
          {superadmin && !inConsole && <SupportBanner />}
          <DiskBanner />
          <BackendBanner />
          {children}
        </main>
      </div>

      {!inConsole && <MobileTabBar path={path ?? "/"} criticalToday={criticalToday} />}
    </div>
  );
}

// Phones: Overview, Cameras, Events and Reports as a bottom tab bar (every role sees these four).
function MobileTabBar({ path, criticalToday }: { path: string; criticalToday: number }) {
  const items = NAV_SECTIONS.slice(0, 2).flatMap((s) => s.items);
  return (
    <nav
      aria-label="Main"
      className={`${GLASS} fixed inset-x-3 bottom-3 z-30 flex rounded-[22px] px-1.5 pt-1 pb-1.5 lg:hidden`}
    >
      {items.map(({ href, label, Icon }) => {
        const on = isNavActive({ href, match: items.find((i) => i.href === href)?.match }, path);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11.5px] ${
              on ? "font-extrabold text-accent" : "font-bold text-muted"
            }`}
          >
            <Icon aria-hidden className="size-[22px]" strokeWidth={on ? 2 : 1.8} />
            {label}
            {href === "/events" && criticalToday > 0 && (
              <span className="absolute top-1 left-[calc(50%+6px)] grid h-[18px] min-w-[18px] place-items-center rounded-full bg-crit px-1 text-[10.5px] font-extrabold text-white">
                {criticalToday}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
