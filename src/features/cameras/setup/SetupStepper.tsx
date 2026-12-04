import Link from "next/link";
import { Check } from "lucide-react";
import { GLASS_SURFACE } from "@/components/ui";

export type SetupStep = "camera" | "usecases" | "zones" | "review";
const STEPS: { key: SetupStep; label: string }[] = [
  { key: "camera", label: "Camera" },
  { key: "usecases", label: "Use cases" },
  { key: "zones", label: "Zones" },
  { key: "review", label: "Review" },
];

// The four setup steps. Once the camera exists every step links, so people can jump back to fix one.
export function SetupStepper({ current, cameraId }: { current: SetupStep; cameraId?: string }) {
  const at = STEPS.findIndex((s) => s.key === current);
  const href = (k: SetupStep) =>
    k === "camera" ? `/config/cameras/${encodeURIComponent(cameraId ?? "")}` : `/config/cameras/${encodeURIComponent(cameraId ?? "")}/setup?step=${k}`;
  return (
    <ol aria-label="Setup steps" className={`${GLASS_SURFACE} mb-5 flex gap-3 overflow-x-auto rounded-[20px] px-5 py-4`}>
      {STEPS.map((s, i) => {
        const done = i < at;
        const on = i === at;
        const circle = done ? "bg-accent text-white" : on ? "bg-ink text-white" : "bg-ink/[0.08] text-muted";
        const body = (
          <>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ${circle}`}>
              {done ? <Check aria-hidden className="size-4" strokeWidth={2.6} /> : i + 1}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-xs font-bold text-muted">Step {i + 1}</span>
              <span className={`text-[14.5px] font-extrabold whitespace-nowrap ${on || done ? "text-ink" : "text-muted"}`}>{s.label}</span>
            </span>
          </>
        );
        return (
          <li key={s.key} aria-current={on ? "step" : undefined} className="flex min-w-0 flex-1 items-center gap-2.5">
            {cameraId && !on ? (
              <Link href={href(s.key)} className="flex min-w-0 items-center gap-2.5 rounded-xl hover:opacity-80">
                {body}
              </Link>
            ) : (
              <span className="flex min-w-0 items-center gap-2.5">{body}</span>
            )}
            {i < STEPS.length - 1 && <span aria-hidden className={`h-0.5 min-w-4 flex-1 rounded ${done ? "bg-accent" : "bg-ink/10"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

// The slots a camera has for use cases, filled from the left.
export function UseCaseSlots({ names, limit }: { names: string[]; limit: number }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[15px] font-extrabold text-ink">Use case slots</span>
        <span className="text-sm font-extrabold text-accent">
          {names.length} of {limit} used
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: limit }, (_, i) =>
          i < names.length ? (
            <span key={i} className="flex h-10 min-w-0 flex-1 basis-28 items-center gap-1.5 truncate rounded-xl bg-accent px-3 text-[13px] font-extrabold text-white">
              <Check aria-hidden className="size-3.5 shrink-0" strokeWidth={2.6} />
              <span className="truncate">{names[i]}</span>
            </span>
          ) : (
            <span key={i} className="flex h-10 min-w-0 flex-1 basis-28 items-center justify-center rounded-xl border-[1.5px] border-dashed border-ink/20 text-[13px] font-bold text-muted">
              Free slot
            </span>
          ),
        )}
      </div>
    </div>
  );
}
