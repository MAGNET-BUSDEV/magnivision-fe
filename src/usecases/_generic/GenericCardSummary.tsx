import { Badge } from "@/components/ui";
import type { CardSummaryProps } from "../registry";
import { summaryValues } from "./summary";

// Day-1 card summary for any use case: its `summary[]` fields read from the engine's `live` values.
export function GenericCardSummary({ useCase, useCaseId, live, enabled }: CardSummaryProps) {
  const values = summaryValues(useCase, live);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-extrabold text-ink">{useCase?.label ?? useCaseId}</span>
        {!enabled ? <Badge tone="off">Off</Badge> : !live ? <Badge tone="off">No data</Badge> : null}
      </div>
      {enabled && values.length > 0 && (
        <dl className="flex flex-wrap gap-x-4 gap-y-1">
          {values.map((v) => (
            <div key={v.label} className="flex items-baseline gap-1.5">
              <dt className="text-xs text-muted">{v.label}</dt>
              <dd className="text-sm font-extrabold text-ink tabular-nums">
                {v.kind === "status" && v.tone ? (
                  <Badge tone={v.tone}>{v.text}</Badge>
                ) : (
                  <>
                    {v.text}
                    {v.unit && <span className="ml-0.5 text-xs font-semibold text-muted">{v.unit}</span>}
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
