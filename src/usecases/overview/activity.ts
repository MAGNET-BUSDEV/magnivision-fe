import type { EventRowDto } from "@/api/generated/magniVisionAPI.schemas";

// Turns an event row into a plain sentence for the Overview's activity feed. Known event types get their own wording;
// any other type falls back to its name, so a new use case shows up without a code change.

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const typeLabel = (t: string) => cap(t.replace(/[._]/g, " "));

export type Activity = { title: string; detail: string | null };

export function describeEvent(e: Pick<EventRowDto, "type" | "data">): Activity {
  const d = (e.data ?? {}) as Record<string, unknown>;
  switch (e.type) {
    case "vehicle_crossing": {
      const kind = str(d.vehicleType) ?? "Vehicle";
      const plate = str(d.plate);
      const dir = d.direction === "EXIT" ? "left" : "entered";
      return { title: `${cap(kind.toLowerCase())}${plate ? ` ${plate}` : ""} ${dir}`, detail: plate ? null : "No plate read" };
    }
    case "cashier_unattended": {
      const sec = num(d.absentSec);
      const min = sec != null ? Math.max(1, Math.round(sec / 60)) : null;
      return { title: min != null ? `Desk unattended for ${min} min` : "Desk unattended", detail: null };
    }
    case "horse_crossing":
      return { title: d.direction === "RETURN" ? "Horse came back" : "Horse left with a rider", detail: null };
    case "capacity_alert": {
      const occ = num(d.occupancy);
      const max = num(d.maxCapacity);
      const full = d.level === "full";
      return {
        title: full ? "Food court is full" : "Food court is near its limit",
        detail: occ != null && max != null ? `${occ} of ${max} guests` : null,
      };
    }
    default:
      return { title: typeLabel(e.type), detail: null };
  }
}

export const isAlert = (severity: string) => /^(warning|critical)$/i.test(severity);

// Groups rows (newest first) as "Now" (last 10 minutes) and then by hour of the site's clock.
export function groupByHour<T extends { time: string }>(rows: T[], hourOf: (iso: string) => string, nowMs: number): { label: string; rows: T[] }[] {
  const out: { label: string; rows: T[] }[] = [];
  for (const r of rows) {
    const recent = nowMs - new Date(r.time).getTime() < 10 * 60_000;
    const h = hourOf(r.time);
    const label = recent ? "Now" : `${h}:00 – ${h}:59`;
    const last = out[out.length - 1];
    if (last && last.label === label) last.rows.push(r);
    else out.push({ label, rows: [r] });
  }
  return out;
}
