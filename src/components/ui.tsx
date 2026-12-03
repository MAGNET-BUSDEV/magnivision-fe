import { type ReactNode, Suspense } from "react";
import Link from "next/link";
import { ChevronRight, Info } from "lucide-react";
import { todayWib } from "@/lib/util";
import { DatePicker } from "./client";

// Page header (mockup pattern): optional breadcrumb and eyebrow, a large title and subtitle, actions on the right.
export function PageHeader({
  title,
  subtitle,
  date,
  tag,
  eyebrow,
  crumbs,
  children,
}: {
  title: string;
  subtitle?: string;
  date?: string;
  tag?: string;
  eyebrow?: ReactNode;
  crumbs?: { label: string; href?: string }[];
  children?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink-2">
            {crumbs.map((c, i) => (
              <span key={c.label} className="inline-flex items-center gap-1.5">
                {i > 0 && <ChevronRight aria-hidden className="size-3.5 text-muted" />}
                {c.href ? (
                  <Link href={c.href} className="hover:text-accent">
                    {c.label}
                  </Link>
                ) : (
                  <span>{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        {eyebrow && <div className="text-[15px] font-extrabold text-accent">{eyebrow}</div>}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[30px] leading-[1.1] font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">{title}</h1>
          {tag && (
            <span className="inline-flex items-center rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-extrabold text-violet-800">
              {tag}
            </span>
          )}
        </div>
        {subtitle && <p className="max-w-[70ch] text-[15px] leading-normal text-ink-2">{subtitle}</p>}
      </div>
      {(children || date) && (
        <div className="flex flex-wrap items-center gap-2.5">
          {date && (
            <Suspense fallback={null}>
              <DatePicker date={date} today={todayWib()} />
            </Suspense>
          )}
          {children}
        </div>
      )}
    </header>
  );
}

// Glass surface shared by cards, tiles and header controls (no blur on cards, so long pages scroll smoothly).
export const GLASS_SURFACE =
  "border border-white/80 bg-white/[0.66] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)]";

// Secondary button (white, thin border), as in the mockup's "Export CSV" and "Full screen".
export const BTN_SECONDARY =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50";
// Primary button (violet with a soft violet shadow).
export const BTN_PRIMARY =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50";

// Segmented control: dark pill on the selected option.
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-ink/[0.06] bg-white/[0.65] p-1 [scrollbar-width:none] ${className}`}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`min-h-[34px] shrink-0 cursor-pointer rounded-[9px] px-3 text-[13px] whitespace-nowrap transition-colors ${
              on ? "bg-ink font-extrabold text-white" : "font-bold text-ink-2 hover:bg-white"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Info strip (blue), as under the Live toolbar in the mockup.
export function InfoNote({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  const cls = tone === "warn" ? "bg-warn-bg text-gold-ink" : "bg-info-bg text-[#1d4fb8]";
  const dot = tone === "warn" ? "bg-warn" : "bg-info";
  return (
    <div role="status" className={`flex items-start gap-2.5 rounded-[14px] px-3.5 py-3 text-sm leading-normal ${cls}`}>
      <span aria-hidden className={`mt-[7px] size-2 shrink-0 rounded-full ${dot}`} />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

export function ProgressBar({
  value,
  max = 100,
  color = "bg-accent",
  className = "",
}: {
  value: number;
  max?: number;
  color?: string;
  className?: string;
}) {
  const percentage = Math.min(100, Math.max(0, Math.round((value / max) * 100)));
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.08] ${className}`}>
      <div
        className={`h-full rounded-full transition-all duration-500 ${color}`}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
}

// KPI tile: icon chip and label, a large value, a short note.
export function Tile({
  label,
  value,
  sub,
  icon,
  badge,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className={`${GLASS_SURFACE} flex min-w-0 flex-col gap-2.5 rounded-[20px] px-[18px] py-4`}>
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && (
            <div className="grid size-[38px] shrink-0 place-items-center rounded-xl bg-violet-100 text-accent [&_svg]:size-[18px]">
              {icon}
            </div>
          )}
          <div className="truncate text-sm font-bold text-ink-2">{label}</div>
        </div>
        {badge}
      </div>
      <div className="text-[28px] leading-tight font-extrabold tracking-[-0.02em] text-ink tabular-nums">{value}</div>
      {sub && <div className="text-xs font-bold text-muted">{sub}</div>}
    </div>
  );
}

export const Tiles = ({ children }: { children: ReactNode }) => (
  <div className="mb-5 grid grid-cols-1 gap-3.5 min-[360px]:grid-cols-2 lg:grid-cols-4">{children}</div>
);

export function Card({
  title,
  subtitle,
  actions,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`${GLASS_SURFACE} flex min-w-0 flex-col gap-3.5 rounded-3xl p-[18px] sm:p-[22px] ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            {title && <h2 className="text-xl font-extrabold tracking-[-0.01em] text-ink">{title}</h2>}
            {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export type Tone = "good" | "warn" | "crit" | "off" | "info" | "violet";
const TONE: Record<Tone, { dot: string; cls: string }> = {
  good: { dot: "bg-good", cls: "bg-good-bg text-good-ink" },
  warn: { dot: "bg-warn", cls: "bg-warn-bg text-gold-ink" },
  crit: { dot: "bg-crit", cls: "bg-crit-bg text-crit-ink" },
  off: { dot: "bg-off", cls: "bg-off-bg text-ink-2" },
  info: { dot: "bg-info", cls: "bg-info-bg text-[#1d4fb8]" },
  violet: { dot: "bg-accent", cls: "bg-violet-100 text-violet-800" },
};

// Status pill: a coloured dot and a label (never colour alone).
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { dot, cls } = TONE[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-extrabold ${cls}`}>
      <span aria-hidden className={`size-[7px] shrink-0 rounded-full ${dot}`} />
      <span>{children}</span>
    </span>
  );
}

export type Severity = "info" | "warning" | "critical" | "INFO" | "WARNING" | "CRITICAL";
const SEV: Record<string, [Tone, string]> = {
  info: ["info", "Info"],
  warning: ["warn", "Warning"],
  critical: ["crit", "Critical"],
  INFO: ["info", "Info"],
  WARNING: ["warn", "Warning"],
  CRITICAL: ["crit", "Critical"],
};
export const SeverityBadge = ({ severity }: { severity: Severity | string }) => {
  const [tone, label] = SEV[severity] ?? ["info", String(severity)];
  return <Badge tone={tone}>{label}</Badge>;
};

export const OnlineBadge = ({ online }: { online: boolean }) =>
  online ? <Badge tone="good">Online</Badge> : <Badge tone="off">Offline</Badge>;

export function Table({
  head,
  rows,
  align = [],
  empty = "Nothing to show.",
  maxH = "",
}: {
  head: string[];
  rows: ReactNode[][];
  align?: ("left" | "right")[];
  empty?: string;
  maxH?: string;
}) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className={`overflow-x-auto ${maxH && `${maxH} overflow-y-auto`}`}>
      <table className="w-full text-sm">
        <thead className={maxH && "sticky top-0 z-10 bg-white/95"}>
          <tr className="text-left">
            {head.map((h, i) => (
              <th
                key={h || i}
                scope="col"
                className={`px-3 py-2 text-[13px] font-bold whitespace-nowrap text-muted ${align[i] === "right" ? "text-right" : ""}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((r, i) => (
            <tr key={i} className="transition-colors hover:bg-accent/[0.06]">
              {r.map((c, j) => (
                <td
                  key={j}
                  className={`border-t border-ink/[0.08] px-3 py-3 align-middle whitespace-nowrap text-ink-2 ${
                    align[j] === "right" ? "text-right" : ""
                  }`}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="py-10 text-center">
    <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-surface-2 text-muted">
      <Info className="size-5 text-accent" />
    </div>
    <p className="mt-3 text-sm font-semibold text-ink-2">{children}</p>
  </div>
);

export const Mono = ({ children }: { children: ReactNode }) => (
  <span className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[0.8125rem] font-medium text-ink-2">
    {children}
  </span>
);

export const Note = ({ children }: { children: ReactNode }) => (
  <p className="mt-4 text-xs text-muted">{children}</p>
);
