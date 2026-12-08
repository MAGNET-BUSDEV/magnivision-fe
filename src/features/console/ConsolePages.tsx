"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Building2 } from "lucide-react";
import { RequireRole } from "@/auth/RequireRole";
import { Badge, BTN_PRIMARY, BTN_SECONDARY, Card, Empty, InfoNote, PageHeader, ProgressBar, Segmented, Table, Tile, Tiles, type Tone } from "@/components/ui";
import { SiteMark } from "@/components/SiteSwitcher";
import { ago } from "@/features/setup/CameraHealthPage";
import { useNow } from "@/lib/useNow";
import {
  HEALTH_LABEL,
  useConsoleSites,
  type ConsoleSite,
  type ProblemLevel,
  type SiteHealth,
  type SiteProblem,
} from "./useConsoleSites";

// Magnivision Console pages (mockups PC-Overview, PC-KlienDetail). Built from this installation's own APIs;
// owners, incident history, licence dates and other sites need the multi-site backend (docs/BE-REQUESTS.md #10).

export const HEALTH_TONE: Record<SiteHealth, Tone> = {
  down: "crit",
  degraded: "warn",
  onboarding: "violet",
  healthy: "good",
  unknown: "off",
};
const LEVEL: Record<ProblemLevel, { label: string; tone: Tone; bar: string }> = {
  critical: { label: "Critical", tone: "crit", bar: "bg-crit" },
  warning: { label: "Warning", tone: "warn", bar: "bg-warn" },
  info: { label: "Info", tone: "violet", bar: "bg-accent" },
};

const siteHref = (s: Pick<ConsoleSite, "id">) => `/console/clients/${encodeURIComponent(s.id)}`;

function SiteBadge({ site }: { site: ConsoleSite }) {
  if (!site.connected) return <Badge tone="off">Not connected</Badge>;
  return <Badge tone={HEALTH_TONE[site.health]}>{HEALTH_LABEL[site.health]}</Badge>;
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

function NotConnectedNote() {
  return (
    <InfoNote>
      This installation serves one client site. The other partner sites show here by name until the backend can serve several
      sites with their health (see docs/BE-REQUESTS.md).
    </InfoNote>
  );
}

// Problems across connected sites, worst first, each with the place to fix it inside the site.
function ProblemsTable({ sites, empty }: { sites: ConsoleSite[]; empty: string }) {
  const items = sites
    .filter((s) => s.connected)
    .flatMap((s) => s.problems.map((p) => ({ site: s, p })))
    .sort((a, b) => ["critical", "warning", "info"].indexOf(a.p.level) - ["critical", "warning", "info"].indexOf(b.p.level));
  const rows = items.map(({ site, p }) => [
      <span key="t" className="flex items-stretch gap-3">
        <span aria-hidden className={`w-1 shrink-0 rounded-full ${LEVEL[p.level].bar}`} />
        <span className="flex min-w-0 flex-col whitespace-normal">
          <span className="font-extrabold text-ink">{p.title}</span>
          <span className="text-xs font-semibold text-muted">{site.name}</span>
        </span>
      </span>,
      <span key="i" className="block max-w-[340px] whitespace-normal text-ink-2">{p.impact}</span>,
      <Badge key="s" tone={LEVEL[p.level].tone}>{LEVEL[p.level].label}</Badge>,
      <Link key="o" href={p.href} className={BTN_SECONDARY}>
        Open
      </Link>,
    ]);
  return (
    <>
      {/* Phones: one stacked row per problem. */}
      <ul className="flex flex-col md:hidden">
        {items.map(({ site, p }) => (
          <li key={`${site.id}-${p.id}`} className="flex items-start gap-3 border-t border-line py-3 first:border-t-0">
            <span aria-hidden className={`mt-1 h-10 w-1 shrink-0 rounded-full ${LEVEL[p.level].bar}`} />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-sm font-extrabold text-ink">{p.title}</span>
              <span className="text-xs font-semibold text-muted">{site.name}</span>
              <span className="text-[13px] text-ink-2">{p.impact}</span>
              <span className="flex items-center justify-between gap-3 pt-1">
                <Badge tone={LEVEL[p.level].tone}>{LEVEL[p.level].label}</Badge>
                <Link href={p.href} className="text-sm font-extrabold text-accent hover:underline">
                  Open
                </Link>
              </span>
            </span>
          </li>
        ))}
        {!items.length && <Empty>{empty}</Empty>}
      </ul>
      <div className="hidden md:block">
        <Table head={["Problem", "Impact", "Severity", ""]} rows={rows} align={["left", "left", "left", "right"]} empty={empty} />
      </div>
    </>
  );
}

function Fact({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <span className={`text-[15px] font-extrabold ${strong ? "text-crit-ink" : "text-ink"}`}>{value}</span>
    </span>
  );
}

function ClientCard({ site }: { site: ConsoleSite }) {
  const first = site.problems[0];
  const line = !site.connected
    ? "Not connected to this installation yet"
    : site.loading
      ? "Checking the site…"
      : first
        ? first.title
        : site.camerasTotal
          ? "All cameras reporting"
          : "No cameras added yet";
  const tone = first?.level === "critical" ? "text-crit-ink" : first?.level === "warning" ? "text-gold-ink" : "text-muted";
  return (
    <article
      className={`flex min-w-0 flex-col gap-4 rounded-[22px] border bg-white/70 p-[18px] ${
        site.health === "down" ? "border-crit/40" : "border-white/80"
      } ${site.connected ? "" : "opacity-70"}`}
    >
      <div className="flex items-start gap-3">
        <SiteMark name={site.name} size={40} health={site.connected ? site.health : undefined} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Link href={siteHref(site)} className="text-base leading-snug font-extrabold text-ink hover:text-accent">
            {site.name}
          </Link>
          <span className="text-xs font-semibold text-muted">{site.location ?? "Location not set"}</span>
        </div>
        <SiteBadge site={site} />
      </div>
      {site.connected ? (
        <div className="grid grid-cols-3 gap-3">
          <Fact label="Cameras reporting" value={`${site.camerasOnline}/${site.camerasTotal}`} strong={site.health === "down"} />
          <Fact label="Use cases" value={site.useCases.length} />
          <Fact label="Critical today" value={site.criticalToday} strong={site.criticalToday > 0} />
        </div>
      ) : null}
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
        <span className={`min-w-0 truncate text-sm font-bold ${site.connected ? tone : "text-muted"}`}>{line}</span>
        {site.connected && (
          <Link href="/" className="inline-flex shrink-0 items-center gap-1 text-sm font-extrabold text-accent hover:underline">
            Open site <ArrowRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
    </article>
  );
}

type Filter = "all" | "help" | "healthy" | "onboarding" | "offline";

function ClientGrid({ sites, search = false }: { sites: ConsoleSite[]; search?: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const count = (f: Filter) => sites.filter((s) => match(s, f)).length;
  const shown = useMemo(
    () =>
      sites.filter((s) => match(s, filter) && (!q.trim() || `${s.name} ${s.location ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()))),
    [sites, filter, q],
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented<Filter>
          label="Filter client sites"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `All ${count("all")}` },
            { value: "help", label: `Need help ${count("help")}` },
            { value: "healthy", label: `Healthy ${count("healthy")}` },
            { value: "onboarding", label: `Onboarding ${count("onboarding")}` },
            { value: "offline", label: `Not connected ${count("offline")}` },
          ]}
        />
        {search && (
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a client or site"
            aria-label="Find a client or site"
            className="h-11 w-full rounded-xl border border-line bg-white/80 px-3.5 text-sm font-semibold outline-none focus:border-accent sm:w-[260px]"
          />
        )}
      </div>
      {shown.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((s) => (
            <ClientCard key={s.id} site={s} />
          ))}
        </div>
      ) : (
        <Empty>No client site matches this filter.</Empty>
      )}
    </div>
  );
}

function match(s: ConsoleSite, f: Filter) {
  if (f === "all") return true;
  if (f === "offline") return !s.connected;
  if (!s.connected) return false;
  if (f === "help") return s.health === "down" || s.health === "degraded";
  return s.health === f;
}

function useSummary(sites: ConsoleSite[]) {
  const live = sites.filter((s) => s.connected);
  const down = live.filter((s) => s.health === "down").length;
  const degraded = live.filter((s) => s.health === "degraded").length;
  const cams = live.reduce((a, s) => a + s.camerasTotal, 0);
  const on = live.reduce((a, s) => a + s.camerasOnline, 0);
  const crit = live.reduce((a, s) => a + s.criticalToday, 0);
  return { live, down, degraded, cams, on, crit };
}

export function ConsoleOverviewPage() {
  const { sites } = useConsoleSites();
  const { live, down, degraded, cams, on, crit } = useSummary(sites);
  const problems = live.reduce((a, s) => a + s.problems.length, 0);
  return (
    <RequireRole min="SUPERADMIN">
      <PageHeader title="Clients overview" subtitle="Every client site Magnet runs, with the ones that need help first." />
      <Tiles>
        <Tile label="Client sites" value={sites.length} sub={`${live.length} connected · ${sites.length - live.length} not connected yet`} />
        <Tile
          label="Need help now"
          value={<span className={down + degraded ? "text-crit-ink" : ""}>{down + degraded}</span>}
          sub={`${down} down · ${degraded} degraded`}
        />
        <Tile label="Cameras reporting" value={`${pct(on, cams)}%`} sub={`${on} of ${cams} on connected sites`} />
        <Tile label="Critical alerts today" value={crit} sub="Across connected sites" />
      </Tiles>
      <div className="flex flex-col gap-5">
        <Card title="Needs help" subtitle={`Problems across clients, worst first. Open the site to fix it. ${problems ? `${problems} open.` : ""}`}>
          <ProblemsTable sites={sites} empty="No problems on connected sites. Every camera is reporting." />
        </Card>
        <Card title="All clients">
          <div className="flex flex-col gap-4">
            <ClientGrid sites={sites} />
            {sites.some((s) => !s.connected) && <NotConnectedNote />}
          </div>
        </Card>
      </div>
    </RequireRole>
  );
}

export function ConsoleClientsPage() {
  const { sites } = useConsoleSites();
  return (
    <RequireRole min="SUPERADMIN">
      <PageHeader title="Clients" subtitle="Every partner site, problems first. Open a client for its health, cameras and licence." />
      <Card>
        <div className="flex flex-col gap-4">
          <ClientGrid sites={sites} search />
          {sites.some((s) => !s.connected) && <NotConnectedNote />}
        </div>
      </Card>
    </RequireRole>
  );
}

export function ConsoleIncidentsPage() {
  const { sites } = useConsoleSites();
  return (
    <RequireRole min="SUPERADMIN">
      <PageHeader title="Incidents" subtitle="Open problems on every connected client site, worst first." />
      <div className="flex flex-col gap-5">
        <Card>
          <ProblemsTable sites={sites} empty="No open problems on connected sites." />
        </Card>
        <InfoNote>Owners, notes and incident history need the backend (docs/BE-REQUESTS.md #10). Until then problems clear on their own when the site recovers.</InfoNote>
      </div>
    </RequireRole>
  );
}

export function ConsoleLicencesPage() {
  const { sites } = useConsoleSites();
  const rows = sites
    .filter((s) => s.connected)
    .flatMap((s) =>
      s.useCases.map((u) => {
        const full = u.quota != null && u.used >= u.quota;
        return [
          <span key="s" className="font-extrabold text-ink">{s.name}</span>,
          <span key="u" className="text-ink-2">{u.label}</span>,
          <span key="q" className="flex min-w-[140px] flex-col gap-1.5">
            <span className={full ? "font-bold text-gold-ink" : ""}>
              {u.quota == null ? `${u.used} cameras · no limit` : `${u.used} of ${u.quota} cameras`}
            </span>
            {u.quota != null && <ProgressBar value={u.used} max={u.quota} color={full ? "bg-warn" : "bg-accent"} />}
          </span>,
          full ? <Badge key="b" tone="warn">Quota full</Badge> : <Badge key="b" tone="good">Licensed</Badge>,
        ];
      }),
    );
  return (
    <RequireRole min="SUPERADMIN">
      <PageHeader title="Licences & usage" subtitle="Licensed use cases per client site and how much of each quota is used." />
      <div className="flex flex-col gap-5">
        <Card>
          <Table head={["Client site", "Use case", "Used", "Status"]} rows={rows} empty="No licensed use cases on connected sites." />
        </Card>
        <InfoNote>Licence end dates and plans are not in the API yet (docs/BE-REQUESTS.md #10).</InfoNote>
      </div>
    </RequireRole>
  );
}

const CAM_STATE: Record<string, { label: string; tone: Tone }> = {
  online: { label: "Online", tone: "good" },
  reconnecting: { label: "Reconnecting", tone: "warn" },
  offline: { label: "Offline", tone: "off" },
};

function Row({ label, value, tone }: { label: string; value: ReactNode; tone?: "crit" | "warn" }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-line py-2.5 text-sm first:border-t-0">
      <span className="text-muted">{label}</span>
      <span className={`text-right font-extrabold ${tone === "crit" ? "text-crit-ink" : tone === "warn" ? "text-gold-ink" : "text-ink"}`}>{value}</span>
    </div>
  );
}

function ProblemList({ problems }: { problems: SiteProblem[] }) {
  if (!problems.length) return <Empty>No open problems. Every camera is reporting.</Empty>;
  return (
    <ul className="flex flex-col">
      {problems.map((p) => (
        <li key={p.id} className="flex items-start gap-3 border-t border-line py-3 first:border-t-0">
          <span aria-hidden className={`mt-1 h-9 w-1 shrink-0 rounded-full ${LEVEL[p.level].bar}`} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-extrabold text-ink">{p.title}</span>
            <span className="text-xs text-muted">{p.impact}</span>
          </span>
          <Link href={p.href} className="shrink-0 text-sm font-extrabold text-accent hover:underline">
            Open
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ConsoleClientDetailPage({ id }: { id: string }) {
  const { sites } = useConsoleSites();
  const now = useNow(10_000);
  const site = sites.find((s) => s.id === id);

  if (!site) {
    return (
      <RequireRole min="SUPERADMIN">
        <PageHeader title="Client not found" crumbs={[{ label: "Clients", href: "/console/clients" }, { label: "Not found" }]} />
        <Empty>No client site with this id. Go back to Clients to pick one.</Empty>
      </RequireRole>
    );
  }

  const crumbs = [{ label: "Clients", href: "/console/clients" }, { label: site.name }];

  if (!site.connected) {
    return (
      <RequireRole min="SUPERADMIN">
        <PageHeader title={site.name} subtitle={site.location ?? undefined} crumbs={crumbs}>
          <SiteBadge site={site} />
        </PageHeader>
        <Card>
          <div className="flex flex-col items-start gap-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-violet-100 text-accent">
              <Building2 aria-hidden className="size-6" />
            </span>
            <h2 className="text-lg font-extrabold text-ink">Not connected to this installation</h2>
            <p className="max-w-[60ch] text-sm text-ink-2">
              Health, cameras and licence for {site.name} will show here once the backend can serve several client sites from one
              console (docs/BE-REQUESTS.md #10).
            </p>
          </div>
        </Card>
      </RequireRole>
    );
  }

  const offline = site.cameras.filter((c) => c.state === "offline");
  const slow = site.cameras.filter((c) => c.state === "reconnecting");
  const order = { offline: 0, reconnecting: 1, online: 2 } as const;
  const cams = [...site.cameras].sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name));
  const down = site.health === "down";
  const rejected = site.problems.find((p) => p.id === "rejected");

  return (
    <RequireRole min="SUPERADMIN">
      <PageHeader
        title={site.name}
        subtitle={[site.location, `${site.camerasTotal} cameras`, `${site.useCases.length} use cases`].filter(Boolean).join(" · ")}
        crumbs={crumbs}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <SiteBadge site={site} />
          <Link href="/" className={BTN_PRIMARY}>
            Open site <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </PageHeader>

      {down && (
        <div role="status" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[18px] border-[1.5px] border-[#F3B4AE] bg-[#FDECEA] px-[18px] py-3.5 text-[14.5px] text-[#8F1F17]">
          <b>Engine offline: no camera is reporting.</b>
          <span>No alerts reach the client while it is down.</span>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card title="Open problems">
            <ProblemList problems={site.problems} />
          </Card>
          <Card title="Site health">
            <div>
              <Row label="Engine" value={site.loading ? "Checking…" : down ? "Not reporting" : "Reporting"} tone={down ? "crit" : undefined} />
              <Row label="Cameras reporting" value={`${site.camerasOnline} of ${site.camerasTotal}`} tone={offline.length ? (down ? "crit" : "warn") : undefined} />
              <Row label="Camera configs rejected" value={rejected ? rejected.title.split(" ")[0] : "None"} tone={rejected ? "warn" : undefined} />
              <Row label="Critical alerts today" value={site.criticalToday} tone={site.criticalToday ? "crit" : undefined} />
              <Row label="Warnings today" value={site.warningsToday} />
            </div>
          </Card>
          <Card title="Licence & use cases">
            {site.useCases.length ? (
              <ul className="flex flex-col">
                {site.useCases.map((u) => (
                  <li key={u.id} className="flex flex-col gap-1.5 border-t border-line py-2.5 first:border-t-0">
                    <span className="flex justify-between gap-3 text-sm">
                      <b className="text-ink">{u.label}</b>
                      <span className="text-muted">{u.quota == null ? `${u.used} cameras · no limit` : `${u.used} of ${u.quota} cameras`}</span>
                    </span>
                    {u.quota != null && <ProgressBar value={u.used} max={u.quota} color={u.used >= u.quota ? "bg-warn" : "bg-accent"} />}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No licensed use cases.</Empty>
            )}
          </Card>
        </div>
        <Card
          title="Cameras"
          subtitle={offline.length || slow.length ? `${offline.length} offline · ${slow.length} reconnecting · problems first` : "All reporting"}
        >
          <Table
            head={["Camera", "Area", "Status", "Last frame"]}
            maxH="max-h-[560px]"
            rows={cams.map((c) => [
              <span key="n" className="font-extrabold text-ink">{c.name}</span>,
              <span key="a" className="text-ink-2">{c.area ?? "—"}</span>,
              <Badge key="s" tone={CAM_STATE[c.state].tone}>{CAM_STATE[c.state].label}</Badge>,
              <span key="f" className="text-muted">{ago(c.lastFrameAt, now)}</span>,
            ])}
            empty="No cameras added yet."
          />
        </Card>
      </div>
    </RequireRole>
  );
}
