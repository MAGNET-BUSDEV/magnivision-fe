"use client";

import { SystemLogTabs, SettingsTabs } from "@/components/client";
import { useState, useMemo } from "react";
import { Search, RefreshCw } from "lucide-react";
import { useSystemLogLogins } from "@/api/generated/system-log/system-log";
import { RequireRole } from "@/auth/RequireRole";
import { PageHeader, Card, Table } from "@/components/ui";
import { CsvLink } from "@/components/CsvLink";
import { fmtLocalTime, localDayRange } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import type { LoginResult, LoginRowDto } from "@/api/generated/magniVisionAPI.schemas";

const RESULT_LABELS: Record<LoginResult, { label: string; badgeCls: string }> = {
  SUCCESS: { label: "Success", badgeCls: "bg-good-bg text-good border-good/25" },
  WRONG_PASSWORD: { label: "Wrong password", badgeCls: "bg-crit-bg text-crit-ink border-crit/25" },
  DISABLED: { label: "Account disabled", badgeCls: "bg-off-bg text-muted border-line" },
  LOCKED: { label: "Account locked (5 wrong tries)", badgeCls: "bg-crit-bg text-crit-ink border-crit/25" },
  RATE_LIMITED: { label: "Rate limited", badgeCls: "bg-warn-bg text-gold-ink border-warn/25" },
  LOGOUT: { label: "Signed out", badgeCls: "bg-off-bg text-ink-2 border-line" },
};

export function LoginsPage({ date: picked }: { date?: string } = {}) {
  const today = useToday();
  const pickedDate = picked ?? today;
  const day = localDayRange(pickedDate);

  const [usernameSearch, setUsernameSearch] = useState("");
  const [resultFilter, setResultFilter] = useState<string>("ALL");

  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [accumulatedRows, setAccumulatedRows] = useState<LoginRowDto[]>([]);

  const queryParams = useMemo(() => {
    return {
      from: day.from,
      to: day.to,
      username: usernameSearch.trim() || undefined,
      result: resultFilter !== "ALL" ? (resultFilter as LoginResult) : undefined,
      cursor,
      limit: 100,
    };
  }, [day.from, day.to, usernameSearch, resultFilter, cursor]);

  const loginsQuery = useSystemLogLogins(queryParams);

  const handleLoadMore = () => {
    if (loginsQuery.data?.nextCursor) {
      if (loginsQuery.data?.rows) {
        const newRows = loginsQuery.data.rows;
        setAccumulatedRows((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const toAdd = newRows.filter((r) => !existingIds.has(r.id));
          return [...prev, ...toAdd];
        });
      }
      setCursor(loginsQuery.data.nextCursor);
    }
  };

  const rows = useMemo(() => {
    const currentRows = loginsQuery.data?.rows ?? [];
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
  }, [loginsQuery.data?.rows, cursor, accumulatedRows]);

  const handleFilterChange = (setter: (v: string) => void, val: string) => {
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
          path="/api/v1/system-log/logins.csv"
          params={{
            from: day.from,
            to: day.to,
            username: usernameSearch.trim() || undefined,
            result: resultFilter !== "ALL" ? resultFilter : undefined,
          }}
        />
      </PageHeader>
      <SystemLogTabs />

      {/* Filter toolbar */}
      <div className="mb-5 grid rounded-3xl border border-white/80 bg-white/[0.66] p-[18px] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] items-end grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={usernameSearch}
            onChange={(e) => handleFilterChange(setUsernameSearch, e.target.value)}
            placeholder="Search by username…"
            className="w-full min-h-11 rounded-xl border border-ink/10 bg-white py-2.5 pl-10 pr-4 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="relative">
          <select
            value={resultFilter}
            onChange={(e) => handleFilterChange(setResultFilter, e.target.value)}
            className="w-full appearance-none min-h-11 rounded-xl border border-ink/10 bg-white py-2.5 px-4 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="ALL">All results</option>
            <option value="SUCCESS">Success (SUCCESS)</option>
            <option value="WRONG_PASSWORD">Wrong password (WRONG_PASSWORD)</option>
            <option value="LOCKED">Account locked (LOCKED)</option>
            <option value="DISABLED">Account disabled (DISABLED)</option>
            <option value="RATE_LIMITED">Rate limited (RATE_LIMITED)</option>
            <option value="LOGOUT">Signed out (LOGOUT)</option>
          </select>
        </div>
      </div>

      <Card
        title={`Sign-in activity (${rows.length})`}
        subtitle="Every sign-in attempt and the IP address it came from"
      >
        <Table
          head={[
            "Time",
            "Username entered",
            "Result",
            "Client IP",
            "Device / user agent",
          ]}
          rows={rows.map((r) => {
            const meta = RESULT_LABELS[r.result] ?? {
              label: r.result,
              badgeCls: "bg-off-bg text-muted border-line",
            };

            return [
              fmtLocalTime(r.time),

              <div key="user" className="flex flex-col">
                <span className="font-extrabold text-forest">{r.username}</span>
                {r.userId && (
                  <span className="text-[10px] text-muted">ID: {r.userId}</span>
                )}
              </div>,

              <span
                key="res"
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold w-fit ${meta.badgeCls}`}
              >
                {meta.label}
              </span>,

              <span key="ip" className="font-mono text-xs text-ink font-semibold">
                {r.ip ?? "—"}
              </span>,

              <span
                key="ua"
                className="text-[11px] text-muted line-clamp-1 max-w-sm"
                title={r.userAgent ?? "—"}
              >
                {r.userAgent ?? "—"}
              </span>,
            ];
          })}
          empty={
            loginsQuery.isLoading
              ? "Loading login history…"
              : rows.length === 0
              ? `No matching sign-ins on ${pickedDate}.`
              : undefined
          }
        />

        {loginsQuery.data?.nextCursor && (
          <div className="mt-6 flex justify-center border-t border-line/60 pt-4">
            <button
              type="button"
              disabled={loginsQuery.isFetching}
              onClick={handleLoadMore}
              className="inline-flex items-center gap-2 min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white disabled:opacity-50"
            >
              <RefreshCw className={`size-3.5 ${loginsQuery.isFetching ? "animate-spin" : ""}`} />
              Load next page
            </button>
          </div>
        )}
      </Card>
    </RequireRole>
  );
}
