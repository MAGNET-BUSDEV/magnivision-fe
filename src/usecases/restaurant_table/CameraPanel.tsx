"use client";

import { Card } from "@/components/ui";
import { GenericCameraPanel } from "../_generic/GenericCameraPanel";
import type { CameraPanelProps } from "../registry";

type LiveTable = { id?: string; name?: string; status?: string; isOccupied?: boolean; personCount?: number; capacity?: number; dwellSec?: number };

// Custom slot for restaurant tables: the table map from `live.tables`, then the generic panel.
export function RestaurantTableCameraPanel(props: CameraPanelProps) {
  const tables = ((props.live?.tables as LiveTable[] | undefined) ?? []).filter(Boolean);
  return (
    <div className="flex flex-col gap-5">
      <Card title="Table map" subtitle={tables.length ? `${tables.filter((t) => t.isOccupied).length} of ${tables.length} taken` : undefined}>
        {tables.length === 0 ? (
          <p className="text-sm text-muted">No table data from the camera yet.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {tables.map((t, i) => (
              <div
                key={t.id ?? i}
                className={`flex aspect-square flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center ${
                  t.isOccupied ? "bg-accent text-white shadow-[0_6px_14px_rgba(110,86,207,0.25)]" : "border border-line bg-white text-ink"
                }`}
              >
                <span className="text-sm font-extrabold">{t.name ?? t.id}</span>
                <span className={`text-[11px] font-semibold ${t.isOccupied ? "text-violet-100" : "text-muted"}`}>
                  {t.isOccupied ? `${t.personCount ?? 0}${t.capacity ? `/${t.capacity}` : ""} · ${Math.round((t.dwellSec ?? 0) / 60)} min` : "Free"}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
      <GenericCameraPanel {...props} />
    </div>
  );
}
