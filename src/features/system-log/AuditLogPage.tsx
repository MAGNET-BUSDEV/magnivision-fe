"use client";

import { SystemLogTabs, SettingsTabs } from "@/components/client";
import { useState, useMemo } from "react";
import {
  Search,
  RefreshCw,
  Eye,
} from "lucide-react";
import { useSystemLogAudit } from "@/api/generated/system-log/system-log";
import { RequireRole } from "@/auth/RequireRole";
import { PageHeader, Card, Table } from "@/components/ui";
import { CsvLink } from "@/components/CsvLink";
import { fmtLocalTime, localDayRange } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import type { AuditRowDto } from "@/api/generated/magniVisionAPI.schemas";

export function AuditLogPage({ date: picked }: { date?: string } = {}) {
  const today = useToday();
  const pickedDate = picked ?? today;
  const day = localDayRange(pickedDate);

  // Filters
  const [actorSearch, setActorSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("ALL");
  const [auditCameraOnly, setAuditCameraOnly] = useState(false);

  // Pagination
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [accumulatedRows, setAccumulatedRows] = useState<AuditRowDto[]>([]);

  // Expanded row for diff view
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  const queryParams = useMemo(() => {
    return {
      from: day.from,
      to: day.to,
      actor: actorSearch.trim() || undefined,
      entity: entityFilter !== "ALL" ? entityFilter : undefined,
      auditCamera: auditCameraOnly ? ("true" as const) : undefined,
      cursor,
      limit: 100,
    };
  }, [day.from, day.to, actorSearch, entityFilter, auditCameraOnly, cursor]);

  const auditQuery = useSystemLogAudit(queryParams);

  const handleLoadMore = () => {
    if (auditQuery.data?.nextCursor) {
      if (auditQuery.data?.rows) {
        const newRows = auditQuery.data.rows;
        setAccumulatedRows((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const toAdd = newRows.filter((r) => !existingIds.has(r.id));
          return [...prev, ...toAdd];
        });
      }
      setCursor(auditQuery.data.nextCursor);
    }
  };

  const rows = useMemo(() => {
    const currentRows = auditQuery.data?.rows ?? [];
    if (!cursor) {
      return currentRows;
    }
    const existingIds = new Set(accumulatedRows.map((r) => r.id));
    const merged = [...accumulatedRows];
    for (const r of currentRows) {
      if (!existingIds.has(r.id)) {
        merged.push(r);
      }
    }
    return merged;
  }, [auditQuery.data?.rows, cursor, accumulatedRows]);

  const handleFilterChange = <T,>(setter: (v: T) => void, val: T) => {
    setter(val);
    setCursor(undefined);
    setAccumulatedRows([]);
  };

  return (
    <RequireRole min="MANAGER">
      <SettingsTabs />
      <PageHeader
        title="System log"
        subtitle="Change history, sign-ins and engine reports."
        date={pickedDate}
      >
        <CsvLink
          path="/api/v1/system-log/audit.csv"
          params={{
            from: day.from,
            to: day.to,
            actor: actorSearch.trim() || undefined,
            entity: entityFilter !== "ALL" ? entityFilter : undefined,
            auditCamera: auditCameraOnly ? "true" : undefined,
          }}
        />
      </PageHeader>
      <SystemLogTabs />

      {/* Filter toolbar */}
      <div className="mb-5 grid rounded-3xl border border-white/80 bg-white/[0.66] p-[18px] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] items-end grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={actorSearch}
            onChange={(e) => handleFilterChange(setActorSearch, e.target.value)}
            placeholder="Search user or actor…"
            className="w-full min-h-11 rounded-xl border border-ink/10 bg-white py-2.5 pl-10 pr-4 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="relative">
          <select
            value={entityFilter}
            onChange={(e) => handleFilterChange(setEntityFilter, e.target.value)}
            className="w-full appearance-none min-h-11 rounded-xl border border-ink/10 bg-white py-2.5 px-4 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="ALL">All entities</option>
            <option value="camera">Camera (camera)</option>
            <option value="camera_config">Camera config (camera_config)</option>
            <option value="model">AI model (model)</option>
            <option value="user">User (user)</option>
            <option value="api_token">API token (api_token)</option>
            <option value="export">CSV export (export)</option>
          </select>
        </div>

        <div className="flex items-center gap-2 px-2">
          <input
            type="checkbox"
            id="audit-only-check"
            checked={auditCameraOnly}
            onChange={(e) => handleFilterChange(setAuditCameraOnly, e.target.checked)}
            className="size-4 rounded border-line text-forest focus:ring-accent/30"
          />
          <label htmlFor="audit-only-check" className="text-xs font-bold text-ink cursor-pointer">
            Sensitive audit cameras only
          </label>
        </div>
      </div>

      <Card
        title={`Audit entries (${rows.length})`}
        subtitle="Newest first. Rows for audit cameras are marked."
      >
        <Table
          head={[
            "Time",
            "Actor",
            "Action and entity",
            "Target / ID",
            "IP address",
            "Changes",
          ]}
          rows={rows.map((r) => {
            const isExpanded = expandedRowId === r.id;
            const hasDiff = r.before || r.after;

            return [
              <div key="time" className="flex flex-col">
                <span>{fmtLocalTime(r.time)}</span>
                {r.auditCamera && (
                  <span className="mt-1 w-fit rounded-full bg-warn-bg px-2 py-0.5 text-[9px] font-extrabold text-gold-ink border border-warn/25">
                    Audit camera
                  </span>
                )}
              </div>,

              <div key="actor" className="flex flex-col">
                <span className="font-extrabold text-forest">{r.actorName}</span>
                <span className="text-[10px] text-muted">Type: {r.actorType}</span>
              </div>,

              <div key="action" className="flex flex-col">
                <span className="font-mono text-xs font-bold text-ink">{r.action}</span>
                <span className="text-[10px] text-muted">{r.entity}</span>
              </div>,

              <span key="target" className="text-xs font-semibold text-ink">
                {r.entityId ?? "—"}
              </span>,

              <span key="ip" className="text-xs font-mono text-muted">
                {r.ip ?? "—"}
              </span>,

              <div key="diff">
                {hasDiff ? (
                  <button
                    type="button"
                    onClick={() => setExpandedRowId(isExpanded ? null : r.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-2.5 py-1 text-xs font-bold text-forest hover:bg-violet-50"
                  >
                    <Eye className="size-3" />
                    <span>{isExpanded ? "Hide diff" : "View diff"}</span>
                  </button>
                ) : (
                  <span className="text-muted text-xs">—</span>
                )}
              </div>,
            ];
          })}
          empty={
            auditQuery.isLoading
              ? "Loading audit log…"
              : rows.length === 0
              ? `No matching audit entries on ${pickedDate}.`
              : undefined
          }
        />

        {/* Expanded Diff Preview Modal / Drawer */}
        {expandedRowId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,46,0.35)] p-4">
            <div className="w-full max-w-2xl rounded-3xl border border-white/80 bg-white p-6 shadow-[0_24px_60px_rgba(27,26,46,0.22)]">
              {(() => {
                const item = rows.find((r) => r.id === expandedRowId);
                if (!item) return null;

                return (
                  <div>
                    <div className="flex items-center justify-between border-b border-line pb-3">
                      <div>
                        <h3 className="text-base font-extrabold text-ink">Diff</h3>
                        <p className="text-xs text-muted">
                          {item.action} on {item.entity} ({item.entityId ?? "—"}) by {item.actorName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedRowId(null)}
                        className="rounded-full p-1 text-muted hover:bg-surface-2 hover:text-ink"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs font-mono">
                      <div className="rounded-2xl border border-crit/25 bg-crit-bg p-4">
                        <div className="text-[11px] font-extrabold text-crit-ink uppercase mb-2">Before</div>
                        <pre className="text-ink-2 whitespace-pre-wrap break-all text-[11px]">
                          {JSON.stringify(item.before, null, 2) || "No previous data"}
                        </pre>
                      </div>

                      <div className="rounded-2xl border border-good/25 bg-good-bg p-4">
                        <div className="text-[11px] font-extrabold text-good uppercase mb-2">After</div>
                        <pre className="text-ink-2 whitespace-pre-wrap break-all text-[11px]">
                          {JSON.stringify(item.after, null, 2) || "No changed data"}
                        </pre>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {auditQuery.data?.nextCursor && (
          <div className="mt-6 flex justify-center border-t border-line/60 pt-4">
            <button
              type="button"
              disabled={auditQuery.isFetching}
              onClick={handleLoadMore}
              className="inline-flex items-center gap-2 min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white disabled:opacity-50"
            >
              <RefreshCw className={`size-3.5 ${auditQuery.isFetching ? "animate-spin" : ""}`} />
              Load next page
            </button>
          </div>
        )}
      </Card>
    </RequireRole>
  );
}
