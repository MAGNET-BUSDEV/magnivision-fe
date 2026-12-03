import type { UseCaseDto, UseCaseSummaryItemDto } from "@/api/generated/magniVisionAPI.schemas";
import type { Tone } from "@/components/ui";

// Turns one `usecase.summary[]` item plus the engine's `live` values into a display value (contract v0.7, §5).

export type SummaryValue = { label: string; text: string; unit?: string; tone?: Tone; kind: UseCaseSummaryItemDto["kind"] };

const TONES: Record<string, Tone> = { ok: "good", good: "good", warning: "warn", warn: "warn", critical: "crit", crit: "crit", info: "info", off: "off" };

const fmt = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return Number.isInteger(v) ? v.toLocaleString("en-US") : (Math.round(v * 10) / 10).toLocaleString("en-US");
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
};

export function summaryValues(useCase: Pick<UseCaseDto, "summary"> | undefined, live: Record<string, unknown> | null): SummaryValue[] {
  return (useCase?.summary ?? []).map((item) => {
    const raw = live ? live[item.field] : undefined;
    if (item.kind === "status") {
      const key = raw === undefined || raw === null ? "" : String(raw);
      const toneName = item.toneMap?.[key];
      // A boolean status reads better as a word than as Yes/No.
      const text = typeof raw === "boolean" ? (raw ? "Present" : "Absent") : fmt(raw);
      return { label: item.label, text, kind: item.kind, tone: toneName ? TONES[toneName] ?? "info" : raw === undefined ? "off" : "info" };
    }
    return { label: item.label, text: fmt(raw), unit: raw === undefined || raw === null ? undefined : item.unit, kind: item.kind };
  });
}
