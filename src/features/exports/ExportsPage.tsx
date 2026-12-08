"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, FileText } from "lucide-react";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { getExportJobsListQueryKey, useExportJobsCreate, useExportJobsList } from "@/api/generated/export-jobs/export-jobs";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import {
  CreateExportJobDtoPeriod,
  ExportJobDtoStatus,
  type CreateExportJobDto,
  type ExportJobDto,
} from "@/api/generated/magniVisionAPI.schemas";
import { ApiError } from "@/api/http";
import { ReportsTabs } from "@/components/client";
import { CsvLink } from "@/components/CsvLink";
import { Badge, Card, Note, PageHeader, Table, type Tone } from "@/components/ui";
import { addDays, fmtLocalTime, localDate, localDayRange, siteZoneLabel, todayLocal } from "@/lib/time";

const INPUT =
  "mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";
const LABEL = "block text-[13px] font-extrabold text-ink";

const PERIODS: { value: CreateExportJobDto["period"]; label: string }[] = [
  { value: CreateExportJobDtoPeriod.day, label: "Daily" },
  { value: CreateExportJobDtoPeriod.week, label: "Weekly" },
  { value: CreateExportJobDtoPeriod.month, label: "Monthly" },
];

const STATUS: Record<ExportJobDto["status"], { label: string; tone: Tone }> = {
  [ExportJobDtoStatus.QUEUED]: { label: "Queued", tone: "info" },
  [ExportJobDtoStatus.DONE]: { label: "Done", tone: "good" },
  [ExportJobDtoStatus.FAILED]: { label: "Failed", tone: "crit" },
  [ExportJobDtoStatus.EXPIRED]: { label: "Expired", tone: "off" },
};

const fmtSize = (bytes: number | null) => (bytes === null ? "—" : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

function PdfForm() {
  const queryClient = useQueryClient();
  const camerasQuery = useCamerasList();
  const usecasesQuery = useUsecasesList();

  const [period, setPeriod] = useState<CreateExportJobDto["period"]>(CreateExportJobDtoPeriod.week);
  // a week runs 7 days from `date`, so the default week is the last 7 days, like the CSV range below
  const [date, setDate] = useState(() => addDays(todayLocal(), -6));
  const [scope, setScope] = useState<"cameras" | "usecase">("cameras");
  const [cameraIds, setCameraIds] = useState<string[]>([]);
  const [useCase, setUseCase] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = useExportJobsCreate({
    mutation: {
      onSuccess: () => {
        setError(null);
        void queryClient.invalidateQueries({ queryKey: getExportJobsListQueryKey() });
      },
      onError: (err) => {
        if (err instanceof ApiError && err.statusCode === 503) setError("The PDF service is not available");
        else if (err instanceof ApiError) setError(err.message || "Could not create the PDF.");
        else setError("Something went wrong.");
      },
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const data: CreateExportJobDto = { period, date };
    if (scope === "cameras" && cameraIds.length > 0) data.cameraIds = cameraIds;
    if (scope === "usecase" && useCase) data.useCase = useCase;
    create.mutate({ data });
  };

  const toggleCamera = (id: string) =>
    setCameraIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <Card title="PDF report" subtitle="Tables and charts, built in the background">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-2xl border border-crit/25 bg-crit-bg p-4 text-xs font-bold text-crit-ink">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 text-crit" />
              <span>{error}</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="pdf-period" className={LABEL}>
              Period
            </label>
            <select
              id="pdf-period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as CreateExportJobDto["period"])}
              className={INPUT}
            >
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pdf-date" className={LABEL}>
              Date
            </label>
            <input
              id="pdf-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="pdf-scope" className={LABEL}>
              Scope
            </label>
            <select
              id="pdf-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as "cameras" | "usecase")}
              className={INPUT}
            >
              <option value="cameras">Cameras</option>
              <option value="usecase">Use case</option>
            </select>
          </div>
        </div>

        {scope === "cameras" ? (
          <fieldset>
            <legend className={LABEL}>Cameras</legend>
            <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(camerasQuery.data ?? []).map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 text-xs font-bold text-ink">
                  <input
                    type="checkbox"
                    checked={cameraIds.includes(c.id)}
                    onChange={() => toggleCamera(c.id)}
                    className="size-4 rounded border-line text-forest focus:ring-accent/30"
                  />
                  {c.name}
                </label>
              ))}
            </div>
            <Note>With nothing picked, every camera is included.</Note>
          </fieldset>
        ) : (
          <div className="sm:max-w-xs">
            <label htmlFor="pdf-usecase" className={LABEL}>
              Use case
            </label>
            <select id="pdf-usecase" value={useCase} onChange={(e) => setUseCase(e.target.value)} className={INPUT}>
              <option value="">All use cases</option>
              {(usecasesQuery.data ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={create.isPending}
            className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
          >
            <FileText className="size-4" />
            {create.isPending ? "Creating…" : "Create PDF"}
          </button>
        </div>
      </form>
    </Card>
  );
}

function JobsList() {
  // Refresh every 3 s while any job is still queued, like the models page.
  const jobsQuery = useExportJobsList({
    query: {
      refetchInterval: (q) => (q.state.data?.some((j) => j.status === ExportJobDtoStatus.QUEUED) ? 3000 : false),
    },
  });
  const periodLabel = (p: string) => PERIODS.find((x) => x.value === p)?.label ?? p;

  const rows = (jobsQuery.data ?? []).map((j) => {
    const s = STATUS[j.status];
    return [
      `${localDate(j.createdAt)} ${fmtLocalTime(j.createdAt)} ${siteZoneLabel()}`,
      `${periodLabel(j.params.period)} · ${j.params.date}`,
      <Badge key="status" tone={s.tone}>
        {s.label}
      </Badge>,
      fmtSize(j.sizeBytes),
      j.status === ExportJobDtoStatus.DONE && j.fileUrl ? (
        <a key="file" href={j.fileUrl} className="text-xs font-extrabold text-forest underline hover:text-forest-dark">
          Download PDF
        </a>
      ) : j.status === ExportJobDtoStatus.FAILED ? (
        <span key="error" className="text-xs font-bold text-crit-ink">
          {j.error ?? "Failed"}
        </span>
      ) : (
        "—"
      ),
    ];
  });

  return (
    <Card title="My reports" subtitle="Files are deleted 7 days after they finish">
      {jobsQuery.isError ? (
        <div className="py-8 text-center text-xs font-bold text-crit-ink">Couldn&apos;t load your reports.</div>
      ) : (
        <Table
          head={["Created", "Period", "Status", "Size", "File"]}
          rows={rows}
          align={["left", "left", "left", "right", "left"]}
          empty="No PDF reports yet."
        />
      )}
    </Card>
  );
}

function CsvSection() {
  const usecasesQuery = useUsecasesList();
  const [to, setTo] = useState(() => todayLocal());
  const [from, setFrom] = useState(() => addDays(todayLocal(), -6));
  const [useCase, setUseCase] = useState("");

  const valid = from !== "" && to !== "" && from <= to;
  // Both dates are inclusive: the range ends at the midnight after `to`.
  const range = valid ? { from: localDayRange(from).from, to: localDayRange(to).to } : null;
  const params = { from: range?.from, to: range?.to, useCase: useCase || undefined };

  const files = [
    { path: "/api/v1/exports/events.csv", name: "Events", sub: "One row per event", extra: {} },
    { path: "/api/v1/exports/intervals.csv", name: "Intervals", sub: "Durations per camera", extra: {} },
    { path: "/api/v1/exports/metrics.csv", name: "Metrics", sub: "Time series per minute", extra: {} },
    { path: "/api/v1/exports/summary.csv", name: "Daily summary", sub: "One row per camera per day", extra: { bucket: "day" } },
  ];

  return (
    <Card title="CSV downloads" subtitle="Both the start and end dates are included">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="csv-from" className={LABEL}>
            From
          </label>
          <input id="csv-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={INPUT} />
        </div>
        <div>
          <label htmlFor="csv-to" className={LABEL}>
            To
          </label>
          <input id="csv-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={INPUT} />
        </div>
        <div>
          <label htmlFor="csv-usecase" className={LABEL}>
            Use case (optional)
          </label>
          <select id="csv-usecase" value={useCase} onChange={(e) => setUseCase(e.target.value)} className={INPUT}>
            <option value="">All use cases</option>
            {(usecasesQuery.data ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {range ? (
        // CsvLink is styled for the dark page band, so the links sit on a forest panel.
        <ul className="mt-4 divide-y divide-white/10 rounded-xl bg-forest px-4">
          {files.map((f) => (
            <li key={f.path} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <div className="text-sm font-extrabold text-white">{f.name}</div>
                <div className="text-xs text-white/70">{f.sub}</div>
              </div>
              <CsvLink path={f.path} params={{ ...params, ...f.extra }} />
            </li>
          ))}
        </ul>
      ) : (
        <Note>The start date must be on or before the end date.</Note>
      )}
    </Card>
  );
}

export function ExportsPage() {
  return (
    <>
      <ReportsTabs />
      <PageHeader title="Export history" subtitle="PDF reports and CSV downloads for a date range, and the files made before." />
      <div className="space-y-6">
        <PdfForm />
        <JobsList />
        <CsvSection />
      </div>
    </>
  );
}
