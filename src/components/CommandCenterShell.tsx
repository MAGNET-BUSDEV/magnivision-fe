"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronsLeft, ChevronsRight, KeyRound, LogOut, Menu, X } from "lucide-react";
import { NAV_SECTIONS, visibleNav, isNavActive, type Role } from "./nav";
import { useMe } from "@/auth/AuthProvider";
import { useAuthLogout } from "@/api/generated/auth/auth";
import { useStatus } from "@/live";
import { BackendBanner } from "./BackendBanner";
import { DiskBanner } from "./DiskBanner";
import { LivePausedBadge } from "./LivePausedBadge";
import { siteTimeZone, siteZoneLabel } from "@/lib/time";

const ROLE_LABEL: Record<string, string> = {
  USER: "Operator · USER",
  MANAGER: "Manager · MANAGER",
  SUPERADMIN: "Admin · SUPERADMIN",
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

// The one place that shows live connection, cameras reporting and the time (the top bar does not repeat it).
function LiveStatusCard({ collapsed }: { collapsed: boolean }) {
  const { cameras, paused } = useStatus();
  const clock = useClock();
  const all = Object.entries(cameras);
  const online = all.filter(([, c]) => c !== null).length;
  const waiting = all.length === 0 && !paused;

  const dot = paused ? "bg-warn" : waiting ? "bg-white/40" : "bg-lime camera-pulse";
  const label = paused ? "Data live terhenti" : waiting ? "Menghubungkan…" : "Live tersambung";
  const labelCls = paused ? "text-warn" : "text-lime";

  if (collapsed) {
    return (
      <Link
        href="/live"
        title={`${label}${all.length ? ` · ${online}/${all.length} kamera melapor` : ""}`}
        className="mx-auto grid size-11 place-items-center rounded-xl border border-white/10 bg-white/[0.07]"
      >
        <span className={`size-2.5 rounded-full ${dot}`} />
      </Link>
    );
  }

  return (
    <Link
      href="/live"
      role="status"
      className="flex flex-col gap-2 rounded-xl border border-white/[0.12] bg-white/[0.07] p-3 text-white transition-colors hover:bg-white/[0.11]"
    >
      <span className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-2 text-xs font-bold ${labelCls}`}>
          <span className={`size-2 rounded-full ${dot}`} />
          {label}
        </span>
        <span className="font-mono text-xs text-side-ink-2" suppressHydrationWarning>
          {clock ?? ""}
        </span>
      </span>
      {all.length > 0 && (
        <>
          <span className="text-xs text-[#e4efe7]">
            <span className="font-extrabold text-white">
              {online} dari {all.length}
            </span>{" "}
            kamera melapor
          </span>
          <span aria-hidden className="flex h-1 gap-[3px]">
            {all.map(([id, c]) => (
              <span key={id} className={`flex-1 rounded-full ${c ? "bg-lime" : "bg-white/25"}`} />
            ))}
          </span>
        </>
      )}
    </Link>
  );
}

const SUB_PAGES: Record<string, string> = {
  "/vehicles": "Gerbang kendaraan",
  "/cashier": "Loket kasir",
  "/restaurant": "Restoran",
  "/rides": "Wahana kuda",
  "/intervals": "Interval",
  "/metrics": "Metrik",
  "/exports": "Ekspor",
  "/system-log/audit": "Audit",
  "/system-log/logins": "Riwayat login",
  "/system-log/system-events": "Kejadian sistem",
};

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
  if (path === "/login") {
    return <>{children}</>;
  }

  const currentRole = (me?.role as Role) || "USER";
  const sections = visibleNav(NAV_SECTIONS, currentRole);

  const crumb = (() => {
    // The account page is reached from the user card, not the menu.
    if (path.startsWith("/account")) return { section: "Akun", label: "Ganti kata sandi" };
    for (const s of sections) {
      const item = s.items.find((i) => isNavActive(i, path));
      if (item) {
        // Pages grouped under one menu item (area tabs, analytics, system log) show "item / page".
        const sub = Object.entries(SUB_PAGES).find(([p]) => path === p || path.startsWith(`${p}/`));
        return sub && item.match ? { section: item.label, label: sub[1] } : { section: s.title, label: item.label };
      }
    }
    return { section: sections[0]?.title ?? "", label: sections[0]?.items[0]?.label ?? "" };
  })();

  return (
    <div className="flex min-h-screen bg-bg text-ink selection:bg-lime selection:text-forest">
      {/* Mobile drawer backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}

      {/* ── Sidebar: desktop (collapsible) and mobile drawer ── */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col overflow-hidden bg-[linear-gradient(180deg,#0f542f_0%,#004422_55%,#00341a_100%)] text-white transition-[width,transform] duration-300 ease-in-out lg:sticky lg:top-0 lg:h-screen ${
          collapsed ? "lg:w-[84px]" : "lg:w-[260px]"
        } ${mobileOpen ? "w-[min(280px,85vw)] translate-x-0" : "w-[min(280px,85vw)] -translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand */}
        <div className={`relative flex shrink-0 items-center gap-2.5 pt-5 pb-4 ${collapsed ? "justify-center px-3" : "px-[18px]"}`}>
          <Link
            href="/"
            className="flex min-w-0 flex-1 items-center gap-2.5"
            title="Magnivision · Taman Safari Bogor"
            onClick={() => setMobileOpen(false)}
          >
            {/* The logo is white artwork: it sits on a brand-green tile. */}
            <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-[#0f542f]">
              <Image src="/logo_safari.svg" alt="Logo Taman Safari" width={28} height={28} className="size-7 object-contain" priority />
            </span>
            {!collapsed && (
              <span className="flex min-w-0 flex-col">
                <span className="text-[17px] leading-tight tracking-tight">
                  <span className="font-extrabold">Magni</span>
                  <span className="font-medium">vision</span>
                </span>
                <span className="truncate text-xs font-semibold text-side-ink-2">Taman Safari Bogor</span>
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="grid size-11 place-items-center rounded-lg border border-white/15 text-side-ink-2 hover:bg-white/10 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="size-4" />
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="hidden size-8 place-items-center rounded-lg border border-white/15 text-side-ink-2 hover:bg-white/10 hover:text-white lg:grid"
              aria-label="Ciutkan sidebar"
              title="Ciutkan sidebar"
            >
              <ChevronsLeft className="size-4" />
            </button>
          )}
        </div>

        {/* Nav sections */}
        <nav
          aria-label="Navigasi utama"
          className="relative flex-1 space-y-4 overflow-y-auto px-3.5 pb-4 [scrollbar-width:thin]"
        >
          {sections.map((sec) => (
            <div key={sec.title} className="space-y-0.5">
              {!collapsed && (
                <div className="px-3 pt-1 pb-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8fb59d]">{sec.title}</div>
              )}
              {sec.items.map((item) => {
                const { href, label, sub, Icon, external } = item;
                const active = isNavActive(item, path);
                const className = `group relative flex items-center gap-3 rounded-[10px] text-sm transition-colors ${
                  collapsed ? "justify-center px-0 py-2.5" : "min-h-[42px] px-3 py-1.5"
                } ${
                  active
                    ? "bg-lime font-extrabold text-forest-dark hover:bg-lime-2"
                    : "font-semibold text-[#e4efe7] hover:bg-white/[0.08] hover:text-white"
                }`;
                const content = (
                  <>
                    <Icon
                      aria-hidden
                      className={`size-[18px] shrink-0 ${active ? "text-forest-dark" : "text-side-ink-2 group-hover:text-white"}`}
                    />
                    {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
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

        {/* Live status and the user card with sign-out */}
        <div className={`relative shrink-0 p-3.5 pt-2 ${collapsed ? "flex flex-col items-center gap-2" : "flex flex-col gap-2.5"}`}>
          <LiveStatusCard collapsed={collapsed} />
          {collapsed ? (
            <>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="hidden size-9 place-items-center rounded-lg border border-white/15 text-side-ink-2 hover:bg-white/10 lg:grid"
                aria-label="Perluas sidebar"
                title="Perluas sidebar"
              >
                <ChevronsRight className="size-4" />
              </button>
              <Link
                href="/account/password"
                className="grid size-9 place-items-center rounded-lg border border-white/15 text-side-ink-2 hover:bg-white/10"
                aria-label="Ganti kata sandi"
                title="Ganti kata sandi"
              >
                <KeyRound className="size-4" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={logoutMutation.isPending}
                className="grid size-9 place-items-center rounded-lg border border-white/15 text-side-ink-2 hover:bg-white/10"
                aria-label="Keluar"
                title="Keluar"
              >
                <LogOut className="size-4" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.12] p-2">
              <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-lime text-xs font-extrabold text-forest-dark">
                {me ? initials(me.name) : "…"}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[13px] font-bold">{me?.name ?? "Memuat akun…"}</span>
                {me && <span className="truncate text-xs text-side-ink-2">{ROLE_LABEL[me.role] ?? me.role}</span>}
              </span>
              <Link
                href="/account/password"
                onClick={() => setMobileOpen(false)}
                aria-current={path.startsWith("/account") ? "page" : undefined}
                className={`grid size-8 shrink-0 place-items-center rounded-lg border border-white/10 hover:bg-white/10 hover:text-white ${
                  path.startsWith("/account") ? "bg-lime text-forest-dark" : "text-side-ink-2"
                }`}
                aria-label="Ganti kata sandi"
                title="Ganti kata sandi"
              >
                <KeyRound className="size-4" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={logoutMutation.isPending}
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-white/10 text-side-ink-2 hover:bg-white/10 hover:text-white disabled:opacity-50"
                aria-label="Keluar"
                title="Keluar"
              >
                <LogOut className="size-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ── Main column ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur-md sm:px-6 2xl:px-8">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="-ml-1 grid size-10 place-items-center rounded-xl border border-line bg-surface text-forest lg:hidden"
            aria-label="Buka menu"
          >
            <Menu className="size-4" />
          </button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]">
            <span className="hidden font-medium text-muted sm:inline">{crumb.section}</span>
            <span aria-hidden className="hidden text-muted sm:inline">/</span>
            <span className="truncate font-bold text-ink">{crumb.label}</span>
          </nav>
          {/* The sidebar status card is hidden on small screens: keep the live warning visible there. */}
          <span className="lg:hidden">
            <LivePausedBadge />
          </span>
        </header>

        <main className="w-full min-w-0 flex-1 px-4 py-6 sm:px-6 2xl:px-8">
          <DiskBanner />
          <BackendBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
