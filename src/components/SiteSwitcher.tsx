"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Building2, Check, ChevronsUpDown, Search } from "lucide-react";
import {
  CURRENT_SITE_ID,
  HEALTH_LABEL,
  siteInitials,
  useConsoleSites,
  type ConsoleSite,
  type SiteHealth,
} from "@/features/console/useConsoleSites";

// Superadmin (Magnet) only: the site switcher pinned to the bottom of the sidebar (mockups PC-Switch, PC-Situs).
// "All clients" opens the Magnivision Console; a client site opens that site. Ctrl/⌘ K opens it from anywhere.

export const HEALTH_DOT: Record<SiteHealth, string> = {
  down: "bg-crit",
  degraded: "bg-warn",
  onboarding: "bg-accent",
  healthy: "bg-good",
  unknown: "bg-off",
};

export function SiteMark({ name, size = 40, health }: { name: string; size?: number; health?: SiteHealth }) {
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      <span
        className="grid size-full place-items-center rounded-xl bg-ink-2 font-extrabold text-white"
        style={{ fontSize: Math.round(size * 0.34) }}
        aria-hidden
      >
        {siteInitials(name)}
      </span>
      {health && <span aria-hidden className={`absolute -right-0.5 -bottom-0.5 size-3 rounded-full shadow-[0_0_0_2px_#fff] ${HEALTH_DOT[health]}`} />}
    </span>
  );
}

function ConsoleMark({ size = 40 }: { size?: number }) {
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-xl bg-violet-100 text-accent" style={{ width: size, height: size }}>
      <Building2 className="size-[45%]" strokeWidth={2} />
    </span>
  );
}

const siteSub = (s: ConsoleSite) =>
  !s.connected
    ? "Not connected yet"
    : s.loading
      ? "Checking…"
      : `${HEALTH_LABEL[s.health]} · ${s.camerasOnline}/${s.camerasTotal} cameras`;

export function SiteSwitcher({
  inConsole,
  collapsed = false,
  onNavigate,
}: {
  inConsole: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const { sites, current } = useConsoleSites();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<CSSProperties | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // Where the list opens (mockup PC-Switch): beside the sidebar, its bottom level with the switcher, when the screen
  // has room; otherwise (phones) just above the switcher. Rendered in <body> so the sidebar never clips or covers it.
  const place = useCallback(() => {
    const b = btn.current?.getBoundingClientRect();
    const side = btn.current?.closest("aside")?.getBoundingClientRect();
    if (!b) return;
    const W = 330;
    const vh = window.innerHeight;
    const right = Math.max(side?.right ?? b.right, 0);
    if (window.innerWidth >= right + 14 + W + 12) {
      setPos({ left: right + 14, bottom: Math.max(vh - b.bottom, 12), width: W, maxHeight: Math.max(Math.min(b.bottom, vh) - 12, 240) });
    } else {
      setPos({ left: Math.max(b.left, 8), bottom: vh - b.top + 8, width: Math.min(Math.max(b.width, 280), window.innerWidth - 16), maxHeight: Math.max(b.top - 16, 240) });
    }
  }, []);

  const toggle = useCallback(() => {
    setQ("");
    place();
    setOpen((o) => !o);
  }, [place]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle();
      } else if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [toggle]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => input.current?.focus({ preventScroll: true }), 0);
    const close = (e: MouseEvent) => {
      const n = e.target as Node;
      if (!ref.current?.contains(n) && !pop.current?.contains(n)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", close);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? sites.filter((s) => `${s.name} ${s.location ?? ""}`.toLowerCase().includes(needle)) : sites;
  }, [q, sites]);
  const showConsole = !q.trim() || "all clients console".includes(q.trim().toLowerCase());

  const go = (href: string) => {
    setOpen(false);
    onNavigate?.();
    router.push(href);
  };

  const label = inConsole ? "All clients" : current.name;
  const sub = inConsole ? `Console · ${plural(sites.length)}` : siteSub(current);
  const mark = inConsole ? <ConsoleMark /> : <SiteMark name={current.name} health={current.health} />;

  const row = "flex min-h-12 w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left";

  return (
    <div ref={ref} className={`relative shrink-0 border-t border-line ${collapsed ? "px-2 py-3" : "px-3 pt-3 pb-3"}`}>
      {!collapsed && <span className="block px-1.5 pb-1.5 text-xs font-bold text-muted">Site</span>}
      <button
        ref={btn}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Site: ${label}. Switch site (Ctrl K)`}
        title={collapsed ? `${label} · switch site (Ctrl K)` : "Switch site (Ctrl K)"}
        onClick={toggle}
        className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border text-left transition-colors ${
          open ? "border-accent/45 bg-white" : "border-line bg-white/65 hover:bg-white"
        } ${collapsed ? "justify-center p-1.5" : "p-2"}`}
      >
        {mark}
        {!collapsed && (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] font-extrabold tracking-[-0.01em] text-ink">{label}</span>
              <span className="truncate text-xs font-semibold text-muted">{sub}</span>
            </span>
            <ChevronsUpDown aria-hidden className="size-[18px] shrink-0 text-muted" />
          </>
        )}
      </button>

      {open && pos && createPortal(
        <div
          ref={pop}
          style={pos}
          className="fixed z-[70] flex flex-col gap-0.5 rounded-[20px] border border-line bg-white p-2 font-sans text-ink shadow-[0_24px_60px_rgba(27,26,46,0.22)]"
        >
          <label className="mb-1 flex h-10 items-center gap-2 rounded-xl bg-[#F1F2F6] px-3 text-muted">
            <Search aria-hidden className="size-4 shrink-0" />
            <input
              ref={input}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Find a client or site"
              aria-label="Find a client or site"
              className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-ink outline-none placeholder:text-muted"
            />
            <kbd className="hidden rounded-md bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold sm:inline">Ctrl K</kbd>
          </label>
          <div role="listbox" aria-label="Switch site" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
            {showConsole && (
              <button
                type="button"
                role="option"
                aria-selected={inConsole}
                onClick={() => go("/console")}
                className={`${row} cursor-pointer ${inConsole ? "bg-violet-50" : "hover:bg-violet-50/60"}`}
              >
                <ConsoleMark size={32} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-extrabold text-ink">All clients · Console</span>
                  <span className="truncate text-xs text-muted">Magnivision Console</span>
                </span>
                {inConsole && <Check aria-hidden className="size-4 text-accent" strokeWidth={2.4} />}
              </button>
            )}
            <span className="px-2.5 pt-2 pb-1 text-xs font-bold text-muted">Client sites · problems first</span>
            {shown.map((s) => {
              const selected = !inConsole && s.id === CURRENT_SITE_ID;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  aria-disabled={!s.connected}
                  disabled={!s.connected}
                  title={s.connected ? undefined : "This installation serves one site. Other sites need the multi-site backend."}
                  onClick={() => go("/")}
                  className={`${row} ${s.connected ? "cursor-pointer hover:bg-violet-50/60" : "cursor-not-allowed opacity-55"} ${selected ? "bg-violet-50" : ""}`}
                >
                  <SiteMark name={s.name} size={32} health={s.connected ? s.health : undefined} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-extrabold text-ink">{s.name}</span>
                    <span className="truncate text-xs text-muted">{siteSub(s)}</span>
                  </span>
                  {selected && <Check aria-hidden className="size-4 text-accent" strokeWidth={2.4} />}
                </button>
              );
            })}
            {shown.length === 0 && !showConsole && <p className="px-2.5 py-3 text-sm text-muted">No client or site matches “{q}”.</p>}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

const plural = (n: number) => `${n} client ${n === 1 ? "site" : "sites"}`;
