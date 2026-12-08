"use client";

import { useState, useMemo } from "react";
import {
  TrendingUp,
  Filter,
  BarChart,
  Calendar,
  Layers,
  ArrowUpRight,
  Maximize2,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useReportsMetricSeries } from "@/api/generated/reports/reports";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { PageHeader, Card, Table, Tile, Tiles, Mono } from "@/components/ui";
import { ReportsTabs } from "@/components/client";
import { CsvLink } from "@/components/CsvLink";
import { fmtLocalTime, localDayRange } from "@/lib/time";
import { useToday } from "@/lib/useToday";
import { fmtNum } from "@/lib/util";
import type { Bucket } from "@/api/generated/magniVisionAPI.schemas";

export function MetricsExplorerPage() {
  const today = useToday();
  const [pickedDate, setPickedDate] = useState(today);
  const day = localDayRange(pickedDate);

  const usecasesQuery = useUsecasesList();
  const camerasQuery = useCamerasList();

  // Extract all available metrics dynamically from usecasesList
  const allMetrics = useMemo(() => {
    const list: Array<{
      name: string;
      label: string;
      unit: string;
      useCaseId: string;
      useCaseLabel: string;
    }> = [];
    for (const uc of usecasesQuery.data ?? []) {
      for (const m of uc.metrics ?? []) {
        list.push({
          name: m.name,
          label: m.label,
          unit: m.unit,
          useCaseId: uc.id,
          useCaseLabel: uc.label,
        });
      }
    }
    return list;
  }, [usecasesQuery.data]);

  // Selected parameters
  const [selectedMetricName, setSelectedMetricName] = useState<string>("occupancy");
  const [selectedCamera, setSelectedCamera] = useState<string>("ALL");
  const [selectedBucket, setSelectedBucket] = useState<Bucket>("5m");
  const [aggMode, setAggMode] = useState<"avg" | "max" | "min" | "above">("max");
  const [aboveThreshold, setAboveThreshold] = useState<number>(50);

  // Active metric descriptor
  const activeMetric = useMemo(() => {
    return allMetrics.find((m) => m.name === selectedMetricName) || allMetrics[0];
  }, [allMetrics, selectedMetricName]);

  // Query metric series
  const seriesQuery = useReportsMetricSeries({
    from: day.from,
    to: day.to,
    name: activeMetric?.name ?? "occupancy",
    useCase: activeMetric?.useCaseId,
    cameraIds: selectedCamera !== "ALL" ? selectedCamera : undefined,
    bucket: selectedBucket,
    ...(aggMode === "above" ? { above: aboveThreshold } : { agg: aggMode }),
  });

  const rows = seriesQuery.data?.rows ?? [];

  // Format data for chart
  const chartData = useMemo(() => {
    return rows.map((r) => ({
      time: fmtLocalTime(r.bucketStart),
      value: r.value ?? 0,
      cameraId: r.cameraId,
    }));
  }, [rows]);

  // Summary statistics
  const stats = useMemo(() => {
    let max = 0;
    let min = Infinity;
    let sum = 0;
    for (const r of rows) {
      const v = r.value ?? 0;
      if (v > max) max = v;
      if (v < min) min = v;
      sum += v;
    }
    const avg = rows.length > 0 ? (sum / rows.length).toFixed(1) : "0";
    return {
      count: rows.length,
      max: rows.length > 0 ? max : 0,
      min: rows.length > 0 && min !== Infinity ? min : 0,
      avg,
    };
  }, [rows]);

  const cameras = camerasQuery.data ?? [];

  return (
    <>
      <ReportsTabs />
      <PageHeader
        title="Metrics"
        subtitle="Time series of every use case metric across all cameras."
        date={pickedDate}
      >
        <CsvLink
          path="/api/v1/exports/metrics.csv"
          params={{
            from: day.from,
            to: day.to,
            name: activeMetric?.name ?? "occupancy",
            useCase: activeMetric?.useCaseId,
            cameraIds: selectedCamera !== "ALL" ? selectedCamera : undefined,
          }}
        />
      </PageHeader>


      {/* Dynamic Pickers Toolbar */}
      <div className="mb-5 grid rounded-3xl border border-white/80 bg-white/[0.66] p-[18px] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] items-end grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Metric Picker */}
        <div>
          <label className="mb-1.5 block text-[13px] font-extrabold text-ink">
            Metric
          </label>
          <select
            value={activeMetric?.name ?? ""}
            onChange={(e) => setSelectedMetricName(e.target.value)}
            className="w-full rounded-xl border border-ink/10 bg-white py-2.5 px-3 text-[13px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            {allMetrics.map((m) => (
              <option key={m.name} value={m.name}>
                {m.label} ({m.name}) · {m.unit}
              </option>
            ))}
          </select>
        </div>

        {/* Camera Filter */}
        <div>
          <label className="mb-1.5 block text-[13px] font-extrabold text-ink">
            Camera
          </label>
          <select
            value={selectedCamera}
            onChange={(e) => setSelectedCamera(e.target.value)}
            className="w-full rounded-xl border border-ink/10 bg-white py-2.5 px-3 text-[13px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="ALL">All relevant cameras</option>
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.id})
              </option>
            ))}
          </select>
        </div>

        {/* Bucket Resolution */}
        <div>
          <label className="mb-1.5 block text-[13px] font-extrabold text-ink">
            Time bucket
          </label>
          <select
            value={selectedBucket}
            onChange={(e) => setSelectedBucket(e.target.value as Bucket)}
            className="w-full rounded-xl border border-ink/10 bg-white py-2.5 px-3 text-[13px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="5m">5 minutes (5m)</option>
            <option value="15m">15 minutes (15m)</option>
            <option value="hour">1 hour (hour)</option>
            <option value="day">1 day (day)</option>
          </select>
        </div>

        {/* Aggregation Mode */}
        <div>
          <label className="mb-1.5 block text-[13px] font-extrabold text-ink">
            Aggregation
          </label>
          <div className="flex gap-2">
            <select
              value={aggMode}
              onChange={(e) => setAggMode(e.target.value as "avg" | "max" | "min" | "above")}
              className="w-full rounded-xl border border-ink/10 bg-white py-2.5 px-3 text-[13px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="max">Maximum (max)</option>
              <option value="avg">Average (avg)</option>
              <option value="min">Minimum (min)</option>
              <option value="above">Time above threshold (above)</option>
            </select>
            {aggMode === "above" && (
              <input
                type="number"
                value={aboveThreshold}
                onChange={(e) => setAboveThreshold(Number(e.target.value))}
                placeholder="Threshold"
                className="w-20 rounded-xl border border-ink/10 bg-white px-2 text-[13px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            )}
          </div>
        </div>
      </div>

      <Tiles>
        <Tile
          label="Peak value"
          value={`${stats.max} ${activeMetric?.unit ?? ""}`}
          sub="Highest value in today's range"
        />
        <Tile
          label="Average"
          value={`${stats.avg} ${activeMetric?.unit ?? ""}`}
          sub="Average across all buckets"
        />
        <Tile
          label="Lowest value"
          value={`${stats.min} ${activeMetric?.unit ?? ""}`}
          sub="Lowest value recorded"
        />
        <Tile
          label="Sample points"
          value={`${stats.count} samples`}
          sub={`Aggregated per ${selectedBucket}`}
        />
      </Tiles>

      {/* Chart */}
      <div className="mb-6">
        <Card
          title={`Time series: ${activeMetric?.label ?? selectedMetricName}`}
          subtitle={`Unit: ${activeMetric?.unit ?? ""} · Aggregation: ${aggMode.toUpperCase()}`}
        >
          {chartData.length > 0 ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, bottom: 0, left: -10 }}>
                  <defs>
                    <linearGradient id="metricGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#c3b5f5" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#6e56cf" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="time" minTickGap={32} tick={{ fontSize: 11, fill: "var(--muted)" }} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: "#6e56cf",
                      border: "1px solid rgba(195, 181, 245, 0.4)",
                      borderRadius: 14,
                      fontSize: 12,
                      color: "#ffffff",
                    }}
                    labelStyle={{ color: "#c3b5f5", fontWeight: "bold" }}
                    formatter={(v) => [`${v} ${activeMetric?.unit ?? ""}`, activeMetric?.label ?? "Value"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#6e56cf"
                    strokeWidth={2.5}
                    fill="url(#metricGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-16 text-center text-xs font-bold text-muted">
              No metric data on {pickedDate}.
            </div>
          )}
        </Card>
      </div>

      {/* Table rows */}
      <Card
        title="Metric samples"
        subtitle={`Showing ${rows.length} time series rows`}
      >
        <Table
          head={["Bucket start", "Camera", "Value", "Unit"]}
          rows={rows.map((r) => [
            fmtLocalTime(r.bucketStart),
            r.cameraId ?? "All cameras",
            <span key="val" className="font-mono text-xs font-black text-forest">
              {r.value ?? 0}
            </span>,
            activeMetric?.unit ?? "—",
          ])}
          empty={
            seriesQuery.isLoading
              ? "Loading time series…"
              : rows.length === 0
              ? "No metric data."
              : undefined
          }
        />
      </Card>
    </>
  );
}
