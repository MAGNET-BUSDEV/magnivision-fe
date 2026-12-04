"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { CameraTabs } from "@/components/client";
import {
  Video,
  Save,
  History,
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Maximize2,
  RefreshCw,
  X,
} from "lucide-react";
import {
  useCameraConfigActive,
  useCameraConfigSave,
  useCameraConfigList,
  useCameraConfigGet,
  useCameraConfigRollback,
} from "@/api/generated/camera-config/camera-config";
import { useCamerasGet } from "@/api/generated/cameras/cameras";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { useStatus } from "@/live";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast, type Role } from "@/auth/roles";
import { RequireRole } from "@/auth/RequireRole";
import { BTN_SECONDARY, PageHeader, Card } from "@/components/ui";
import { ApiError } from "@/api/http";
import { fmtLocalTime, siteZoneLabel } from "@/lib/time";
import { cameraUseCases, primaryUseCase, readUseCaseStatus } from "@/lib/camera-usecases";
import { useQueryClient } from "@tanstack/react-query";
import type {
  CameraViewDto,
  ConfigVersionDto,
  UseCaseDto,
} from "@/api/generated/magniVisionAPI.schemas";
import {
  clampPoint,
  isValidPolygon,
  generateZoneId,
  findGeometryNodes,
  type Point,
} from "./zone-utils";

interface ZoneEditorInnerProps {
  id: string;
  camera: CameraViewDto;
  initialConfig: ConfigVersionDto;
  usecase?: UseCaseDto;
  useCaseId: string;
  userRole: Role;
  /** Inside the camera setup wizard: no page header, camera tabs or use case pills (the wizard has its own). */
  embedded?: boolean;
  refetchConfig: () => Promise<unknown>;
}

function ZoneEditorInner({
  id,
  camera,
  initialConfig,
  usecase,
  useCaseId,
  userRole,
  refetchConfig,
  embedded = false,
}: ZoneEditorInnerProps) {
  const queryClient = useQueryClient();
  const { cameras: liveStatus } = useStatus();
  // Contract v0.8: the engine reports applied version and rejection per use case.
  const cameraLive = readUseCaseStatus(liveStatus[id], useCaseId);

  // Local state for settings editing
  const [settings, setSettings] = useState<Record<string, unknown>>(
    () => (initialConfig.settings as Record<string, unknown>) ?? {}
  );
  const [baseVersion, setBaseVersion] = useState<number>(initialConfig.version);
  const [saveNote, setSaveNote] = useState<string>("");

  // Canvas / Frame state
  const [frameError, setFrameError] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);

  const settingsSchema = (usecase?.settingsSchema ?? {}) as Record<string, unknown>;
  const geometryNodes = findGeometryNodes(settingsSchema);

  const [selectedGeoPathOverride, setSelectedGeoPath] = useState<string | null>(null);
  const selectedGeoPath =
    selectedGeoPathOverride ?? (geometryNodes[0]?.path.join(".") || "");

  const [selectedListItemId, setSelectedListItemId] = useState<string | null>(null);

  // Status and feedback
  const [saveState, setSaveState] = useState<"IDLE" | "SAVED">("IDLE");
  const [saveVersionNumber, setSaveVersionNumber] = useState<number | null>(null);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const [staleModalOpen, setStaleModalOpen] = useState(false);

  // History Drawer state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedHistoryVersion, setSelectedHistoryVersion] = useState<number | null>(null);

  // Derive applied status with live engine
  const effectiveSaveState: "IDLE" | "SAVED" | "APPLIED" | "REJECTED" = (() => {
    if (saveState === "SAVED" && saveVersionNumber !== null) {
      if (cameraLive?.appliedVersion === saveVersionNumber) {
        return "APPLIED";
      } else if (cameraLive?.configError) {
        return "REJECTED";
      }
      return "SAVED";
    }
    return saveState;
  })();

  const effectiveErrorMessage =
    saveErrorMessage ||
    (effectiveSaveState === "REJECTED" ? cameraLive?.configError : null);

  // Save Mutation
  const saveMutation = useCameraConfigSave({
    mutation: {
      onSuccess: (res) => {
        setSaveVersionNumber(res.version);
        setBaseVersion(res.version);
        setSaveState("SAVED");
        setSaveErrorMessage(null);
        setSaveNote("");
        queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${id}/usecases/${useCaseId}/config`] });
        queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${id}/usecases/${useCaseId}/config/versions`] });
        queryClient.invalidateQueries({ queryKey: ["/api/v1/cameras"] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          if (err.code === "STALE_VERSION" || err.statusCode === 409) {
            setStaleModalOpen(true);
          } else {
            setSaveErrorMessage(err.message || "Could not save the zone configuration.");
          }
        } else {
          setSaveErrorMessage("Something went wrong while saving.");
        }
      },
    },
  });

  // Rollback Mutation
  const rollbackMutation = useCameraConfigRollback({
    mutation: {
      onSuccess: (res) => {
        setSaveVersionNumber(res.version);
        setBaseVersion(res.version);
        setSaveState("SAVED");
        setHistoryOpen(false);
        queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${id}/usecases/${useCaseId}/config`] });
        queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${id}/usecases/${useCaseId}/config/versions`] });
        queryClient.invalidateQueries({ queryKey: ["/api/v1/cameras"] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          setSaveErrorMessage(`Rollback failed: ${err.message}`);
        }
      },
    },
  });

  const versionsQuery = useCameraConfigList(id, useCaseId, { query: { enabled: historyOpen } });
  const versionDetailQuery = useCameraConfigGet(
    id,
    useCaseId,
    selectedHistoryVersion ?? 0,
    { query: { enabled: historyOpen && selectedHistoryVersion !== null } }
  );

  // Geometry manipulation helpers
  const getNestedValue = (obj: Record<string, unknown>, path: string[]) => {
    let curr: unknown = obj;
    for (const p of path) {
      if (curr && typeof curr === "object" && p in curr) {
        curr = (curr as Record<string, unknown>)[p];
      } else {
        return undefined;
      }
    }
    return curr;
  };

  const updateNestedValue = (path: string[], value: unknown) => {
    setSettings((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      let curr = next;
      for (let i = 0; i < path.length - 1; i++) {
        const p = path[i];
        if (!curr[p] || typeof curr[p] !== "object") {
          curr[p] = {};
        }
        curr = curr[p];
      }
      curr[path[path.length - 1]] = value;
      return next;
    });
  };

  // Canvas click to add/move points
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canvasRef.current || !selectedGeoPath) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const pt = clampPoint([x, y]);

    const pathArray = selectedGeoPath.split(".");
    const activeNode = geometryNodes.find((g) => g.path.join(".") === selectedGeoPath);
    if (!activeNode) return;

    if (activeNode.type === "polygon") {
      const currentPoints = (getNestedValue(settings, pathArray) as Point[]) || [];
      updateNestedValue(pathArray, [...currentPoints, pt]);
    } else if (activeNode.type === "line") {
      const currentLine = (getNestedValue(settings, pathArray) as { start?: Point; end?: Point }) || {};
      if (!currentLine.start) {
        updateNestedValue(pathArray, { ...currentLine, start: pt });
      } else {
        updateNestedValue(pathArray, { ...currentLine, end: pt });
      }
    } else if (activeNode.type === "polygon-list") {
      const currentList = (getNestedValue(settings, pathArray) as Array<{ id: string; name: string; polygon: Point[] }>) || [];
      if (!selectedListItemId) return;
      const updatedList = currentList.map((item) => {
        if (item.id === selectedListItemId) {
          const pts = item.polygon || [];
          return { ...item, polygon: [...pts, pt] };
        }
        return item;
      });
      updateNestedValue(pathArray, updatedList);
    }
  };

  const handleSave = () => {
    setSaveErrorMessage(null);

    // Validate polygons meet 3-point rule before saving
    for (const node of geometryNodes) {
      if (node.type === "polygon") {
        const pts = getNestedValue(settings, node.path) as Point[];
        if (pts && pts.length > 0 && !isValidPolygon(pts)) {
          setSaveErrorMessage(`The polygon for "${node.title}" needs at least 3 points.`);
          return;
        }
      } else if (node.type === "polygon-list") {
        const list = (getNestedValue(settings, node.path) as Array<{ id: string; name: string; polygon: Point[] }>) || [];
        for (const item of list) {
          if (item.polygon && item.polygon.length > 0 && !isValidPolygon(item.polygon)) {
            setSaveErrorMessage(`The polygon for "${item.name}" needs at least 3 points.`);
            return;
          }
        }
      }
    }

    saveMutation.mutate({
      id,
      useCase: useCaseId,
      data: {
        baseVersion,
        settings,
        note: saveNote.trim() || undefined,
      },
    });
  };

  const handleReloadLatest = () => {
    setStaleModalOpen(false);
    refetchConfig().then((res) => {
      const data = (res as { data?: { settings?: unknown; version: number } }).data;
      if (data) {
        setSettings((data.settings as Record<string, unknown>) ?? {});
        setBaseVersion(data.version);
      }
    });
  };

  const activeNode = geometryNodes.find((g) => g.path.join(".") === selectedGeoPath);
  const activePathArray = selectedGeoPath ? selectedGeoPath.split(".") : [];

  return (
    <>
      {!embedded && (
      <>
      <PageHeader
        crumbs={[{ label: "Cameras", href: "/config/cameras" }, { label: camera?.name ?? id }]}
        tag={`v${baseVersion}`}
        title={camera?.name ?? id}
        subtitle={`${id}${camera?.area ? `, ${camera.area} area` : ""}, ${usecase?.label ?? useCaseId}. Active version v${baseVersion}.`}
      >
        <Link href={`/live?cam=${encodeURIComponent(id)}`} className={BTN_SECONDARY}>
          <Video aria-hidden className="size-[18px]" /> View live
        </Link>
      </PageHeader>
      <CameraTabs id={id} />
      {cameraUseCases(camera).length > 1 && (
        <nav aria-label="Use case" className="mb-4 flex flex-wrap gap-2">
          {cameraUseCases(camera).map((u) => (
            <Link
              key={u.useCase}
              href={`/config/cameras/${encodeURIComponent(id)}/zones?useCase=${encodeURIComponent(u.useCase)}`}
              aria-current={u.useCase === useCaseId ? "page" : undefined}
              className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-extrabold ${
                u.useCase === useCaseId ? "bg-ink text-white" : "border border-ink/10 bg-white/70 text-ink-2 hover:bg-white"
              }`}
            >
              {u.useCase}
              {!u.enabled && <span className="ml-1.5 text-xs font-semibold opacity-70">off</span>}
            </Link>
          ))}
        </nav>
      )}
      </>
      )}

      {/* Save bar: status of the last save, version history, save */}
      <div className="sticky top-14 z-20 lg:top-[84px] -mx-1 mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface/95 px-3 py-2.5 shadow-[0_6px_16px_rgba(27,26,46,0.06)] backdrop-blur">
        <span className="px-1 text-xs font-medium text-muted">Saving creates a new version, then the engine applies it.</span>
        <div className="flex flex-wrap items-center gap-2">
          {effectiveSaveState === "APPLIED" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-good/25 bg-good-bg px-3 py-1 text-xs font-extrabold text-good">
              <CheckCircle2 className="size-3.5 text-good" />
              Diterapkan ✓ (v{saveVersionNumber})
            </span>
          )}
          {effectiveSaveState === "SAVED" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-100 px-3 py-1 text-xs font-extrabold text-forest">
              <Clock className="size-3.5 animate-spin text-forest" />
              Saved · applying to the AI engine…
            </span>
          )}
          {effectiveSaveState === "REJECTED" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-crit/25 bg-crit-bg px-3 py-1 text-xs font-bold text-crit-ink">
              <AlertCircle className="size-3.5 text-crit" />
              Rejected: {effectiveErrorMessage}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              setHistoryOpen(true);
              setSelectedHistoryVersion(null);
            }}
            className="inline-flex items-center gap-1.5 min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink-2 shadow-sm transition hover:border-violet-200 hover:bg-violet-50"
          >
            <History className="size-4" />
            Version history (v{baseVersion})
          </button>

          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
          >
            <Save className="size-4" />
            {saveMutation.isPending ? "Saving…" : "Save configuration"}
          </button>
        </div>
      </div>

      {effectiveErrorMessage && effectiveSaveState !== "REJECTED" && (
        <div role="alert" className="mb-6 rounded-2xl border border-crit/25 bg-crit-bg p-4 text-xs font-bold text-crit-ink">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-crit" />
            <span>{effectiveErrorMessage}</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 16:9 Canvas & Interactive Drawing Area */}
        <div className="lg:col-span-8 space-y-4">
          <Card
            title="Camera canvas"
            subtitle="Click the canvas to add polygon points or a tripwire line"
            actions={
              <button
                type="button"
                onClick={() => {
                  setFrameError(false);
                  setFrameKey((k) => k + 1);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-muted hover:text-forest"
              >
                <RefreshCw className="size-3" />
                Refresh frame
              </button>
            }
          >
            {/* 16:9 Aspect Ratio Frame Container */}
            <div
              ref={canvasRef}
              onClick={handleCanvasClick}
              className="group relative aspect-video w-full cursor-crosshair overflow-hidden rounded-2xl border-2 border-dashed border-line bg-[#14132a] select-none"
            >
              {/* Background Frame Image */}
              {!frameError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/v1/cameras/${id}/frame?t=${frameKey}`}
                  alt="Camera Live Frame"
                  onError={() => setFrameError(true)}
                  className="absolute inset-0 size-full object-contain pointer-events-none"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#14132a]/90 text-[#a3a7bd] p-4 text-center pointer-events-none">
                  <div className="rounded-full bg-white/10 p-3 mb-2">
                    <Maximize2 className="size-6 text-[#a3a7bd]" />
                  </div>
                  <span className="text-xs font-extrabold text-[#e1e3ee]">No image from the camera yet</span>
                  <span className="text-[10px] text-muted mt-1 max-w-sm">
                    The camera hasn&apos;t sent a frame yet or is offline. You can still draw zones on this 16:9 canvas.
                  </span>
                </div>
              )}

              {/* SVG Overlay for Polygons and Lines */}
              <svg className="absolute inset-0 size-full pointer-events-none">
                {geometryNodes.map((node) => {
                  const isCurrent = node.path.join(".") === selectedGeoPath;
                  const nodeColor = isCurrent ? "#9b8af0" : "#0284c7"; // lime vs sky
                  const fillColor = isCurrent ? "rgba(110, 86, 207, 0.25)" : "rgba(2, 132, 199, 0.15)";

                  if (node.type === "polygon") {
                    const pts = (getNestedValue(settings, node.path) as Point[]) || [];
                    if (pts.length === 0) return null;
                    const pointsStr = pts.map((p) => `${p[0] * 100}%,${p[1] * 100}%`).join(" ");

                    return (
                      <g key={node.path.join(".")}>
                        <polygon
                          points={pointsStr}
                          stroke={nodeColor}
                          strokeWidth="2.5"
                          fill={fillColor}
                          strokeDasharray={isCurrent ? "none" : "4 2"}
                        />
                        {pts.map((p, idx) => (
                          <circle
                            key={idx}
                            cx={`${p[0] * 100}%`}
                            cy={`${p[1] * 100}%`}
                            r="5"
                            fill="#ffffff"
                            stroke={nodeColor}
                            strokeWidth="2.5"
                          />
                        ))}
                      </g>
                    );
                  }

                  if (node.type === "line") {
                    const line = (getNestedValue(settings, node.path) as { start?: Point; end?: Point }) || {};
                    if (!line.start) return null;

                    return (
                      <g key={node.path.join(".")}>
                        {line.end ? (
                          <line
                            x1={`${line.start[0] * 100}%`}
                            y1={`${line.start[1] * 100}%`}
                            x2={`${line.end[0] * 100}%`}
                            y2={`${line.end[1] * 100}%`}
                            stroke="#eab308"
                            strokeWidth="3"
                          />
                        ) : null}
                        <circle
                          cx={`${line.start[0] * 100}%`}
                          cy={`${line.start[1] * 100}%`}
                          r="6"
                          fill="#ffffff"
                          stroke="#eab308"
                          strokeWidth="2"
                        />
                        {line.end && (
                          <circle
                            cx={`${line.end[0] * 100}%`}
                            cy={`${line.end[1] * 100}%`}
                            r="6"
                            fill="#ffffff"
                            stroke="#eab308"
                            strokeWidth="2"
                          />
                        )}
                      </g>
                    );
                  }

                  if (node.type === "polygon-list") {
                    const list = (getNestedValue(settings, node.path) as Array<{ id: string; name: string; polygon: Point[] }>) || [];
                    return (
                      <g key={node.path.join(".")}>
                        {list.map((item) => {
                          const pts = item.polygon || [];
                          if (pts.length === 0) return null;
                          const isItemSelected = isCurrent && selectedListItemId === item.id;
                          const color = isItemSelected ? "#10b981" : "#64748b";
                          const fill = isItemSelected ? "rgba(16, 185, 129, 0.3)" : "rgba(100, 116, 139, 0.15)";
                          const pointsStr = pts.map((p) => `${p[0] * 100}%,${p[1] * 100}%`).join(" ");

                          return (
                            <g key={item.id}>
                              <polygon
                                points={pointsStr}
                                stroke={color}
                                strokeWidth="2"
                                fill={fill}
                              />
                              {pts.map((p, idx) => (
                                <circle
                                  key={idx}
                                  cx={`${p[0] * 100}%`}
                                  cy={`${p[1] * 100}%`}
                                  r="4"
                                  fill="#ffffff"
                                  stroke={color}
                                  strokeWidth="2"
                                />
                              ))}
                            </g>
                          );
                        })}
                      </g>
                    );
                  }

                  return null;
                })}
              </svg>
            </div>

            {/* Drawing Controls toolbar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold uppercase text-ink-2">Active shape:</span>
                <select
                  value={selectedGeoPath}
                  onChange={(e) => {
                    setSelectedGeoPath(e.target.value);
                    setSelectedListItemId(null);
                  }}
                  className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-forest focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                >
                  {geometryNodes.map((n) => (
                    <option key={n.path.join(".")} value={n.path.join(".")}>
                      {n.title} ({n.type})
                    </option>
                  ))}
                </select>
              </div>

              {activeNode && (
                <div className="flex items-center gap-2">
                  {activeNode.type === "polygon" && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const pts = (getNestedValue(settings, activePathArray) as Point[]) || [];
                          if (pts.length > 0) {
                            updateNestedValue(activePathArray, pts.slice(0, -1));
                          }
                        }}
                        className="min-h-10 rounded-xl border border-ink/10 bg-white px-3 py-1.5 text-sm font-semibold text-ink-2 hover:bg-surface-2"
                      >
                        Remove last point
                      </button>
                      <button
                        type="button"
                        onClick={() => updateNestedValue(activePathArray, [])}
                        className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-crit hover:bg-crit-bg"
                      >
                        Reset polygon
                      </button>
                    </>
                  )}

                  {activeNode.type === "line" && (
                    <button
                      type="button"
                      onClick={() => updateNestedValue(activePathArray, {})}
                      className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-crit hover:bg-crit-bg"
                    >
                      Reset line
                    </button>
                  )}
                </div>
              )}
            </div>
          </Card>

          {/* Polygon-List Sub-Manager (e.g. Restaurant Tables) */}
          {activeNode?.type === "polygon-list" && (
            <Card
              title={`${activeNode.title} list`}
              subtitle="Manage a polygon per item (add, rename or remove zones)"
              actions={
                <button
                  type="button"
                  onClick={() => {
                    const list = (getNestedValue(settings, activePathArray) as Array<{ id: string; name: string; polygon: Point[] }>) || [];
                    const existingIds = list.map((l) => l.id);
                    const newId = generateZoneId("table", existingIds);
                    const newItem = {
                      id: newId,
                      name: `Table ${list.length + 1}`,
                      polygon: [],
                    };
                    updateNestedValue(activePathArray, [...list, newItem]);
                    setSelectedListItemId(newId);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-forest px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-accent-hover"
                >
                  <Plus className="size-3.5" />
                  Add item
                </button>
              }
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(((getNestedValue(settings, activePathArray) as Array<{ id: string; name: string; polygon: Point[] }>) || []).map((item) => {
                  const isSelected = selectedListItemId === item.id;
                  const ptsCount = (item.polygon || []).length;

                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedListItemId(item.id)}
                      className={`cursor-pointer rounded-2xl border p-3 transition ${
                        isSelected
                          ? "border-good bg-good-bg shadow-sm"
                          : "border-line bg-surface hover:border-violet-200"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-ink">{item.name}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const list = (getNestedValue(settings, activePathArray) as Array<{ id: string; name: string; polygon: Point[] }>) || [];
                            updateNestedValue(
                              activePathArray,
                              list.filter((l) => l.id !== item.id)
                            );
                            if (selectedListItemId === item.id) setSelectedListItemId(null);
                          }}
                          className="text-muted hover:text-crit"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>

                      <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                        <span className="font-mono">{item.id}</span>
                        <span>{ptsCount} points</span>
                      </div>
                    </div>
                  );
                }))}
              </div>
            </Card>
          )}
        </div>

        {/* Right: Dynamic Settings & Threshold Form */}
        <div className="lg:col-span-4 space-y-4">
          <Card
            title="Thresholds and detection logic"
            subtitle="Analytics parameters from the use case's schema"
          >
            <div className="space-y-4">
              {Boolean(settingsSchema["properties"]) &&
                Object.entries(settingsSchema["properties"] as Record<string, Record<string, unknown>>)
                  .filter(([, val]) => !val["x-geometry"])
                  .map(([propKey, propVal]) => {
                    const minRole = (propVal["x-minRole"] as Role) || "USER";
                    const isAllowed = roleAtLeast(userRole, minRole);
                    const propType = propVal["type"] as string;
                    const valCurrent = settings[propKey] ?? propVal["default"];

                    return (
                      <div key={propKey} className="rounded-2xl border border-line/60 bg-surface-2 p-3">
                        <div className="flex items-center justify-between">
                          <label className="text-[13px] font-extrabold text-ink">
                            {String(propVal["title"] || propKey)}
                          </label>
                          {!isAllowed && (
                            <span className="rounded-md bg-warn-bg px-1.5 py-0.5 text-[9px] font-bold text-gold-ink">
                              Needs {minRole}
                            </span>
                          )}
                        </div>

                        {Boolean(propVal["description"]) && (
                          <p className="mt-0.5 text-[11px] text-muted">
                            {String(propVal["description"])}
                          </p>
                        )}

                        <div className="mt-2">
                          {propType === "boolean" ? (
                            <label className="inline-flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={!isAllowed}
                                checked={Boolean(valCurrent)}
                                onChange={(e) =>
                                  setSettings((prev) => ({ ...prev, [propKey]: e.target.checked }))
                                }
                                className="size-4 rounded border-line text-forest focus:ring-accent/30 disabled:opacity-50"
                              />
                              <span className="text-xs font-bold text-ink">Active</span>
                            </label>
                          ) : propType === "number" || propType === "integer" ? (
                            <input
                              type="number"
                              disabled={!isAllowed}
                              min={propVal["minimum"] as number | undefined}
                              max={propVal["maximum"] as number | undefined}
                              value={valCurrent !== undefined ? Number(valCurrent) : ""}
                              onChange={(e) =>
                                setSettings((prev) => ({
                                  ...prev,
                                  [propKey]: e.target.value === "" ? 0 : Number(e.target.value),
                                }))
                              }
                              className="w-full min-h-10 rounded-xl border border-ink/10 bg-white px-3 py-1.5 text-sm font-semibold text-ink disabled:bg-surface-3 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                            />
                          ) : (
                            <input
                              type="text"
                              disabled={!isAllowed}
                              value={String(valCurrent ?? "")}
                              onChange={(e) =>
                                setSettings((prev) => ({ ...prev, [propKey]: e.target.value }))
                              }
                              className="w-full min-h-10 rounded-xl border border-ink/10 bg-white px-3 py-1.5 text-sm font-semibold text-ink disabled:bg-surface-3 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}

              <div className="pt-2">
                <label className="block text-[13px] font-extrabold text-ink">
                  Change note (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={saveNote}
                  onChange={(e) => setSaveNote(e.target.value)}
                  placeholder="e.g. Moved the tripwire after the camera was repositioned"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* History and Rollback Modal */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,46,0.35)] p-4">
          <div className="w-full max-w-2xl rounded-3xl border border-white/80 bg-white p-6 shadow-[0_24px_60px_rgba(27,26,46,0.22)]">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <div className="flex items-center gap-2">
                <History className="size-5 text-forest" />
                <h3 className="text-base font-extrabold text-ink">Camera configuration history</h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-muted hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-4 max-h-96 overflow-y-auto space-y-3">
              {versionsQuery.isLoading ? (
                <div className="py-8 text-center text-xs font-bold text-muted">Loading history…</div>
              ) : (versionsQuery.data ?? []).length === 0 ? (
                <div className="py-8 text-center text-xs font-bold text-muted">No configuration history yet.</div>
              ) : (
                (versionsQuery.data ?? []).map((ver) => {
                  const isCurrent = ver.version === baseVersion;
                  const isSelected = selectedHistoryVersion === ver.version;

                  return (
                    <div
                      key={ver.version}
                      className={`rounded-2xl border p-4 transition ${
                        isCurrent
                          ? "border-forest bg-forest/5"
                          : isSelected
                          ? "border-lime bg-lime/10"
                          : "border-line bg-surface"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-accent">Version {ver.version}</span>
                          {isCurrent && (
                            <span className="rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-white">
                              Active
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedHistoryVersion(isSelected ? null : ver.version)
                            }
                            className="text-xs font-bold text-forest hover:underline"
                          >
                            {isSelected ? "Hide diff" : "View changes"}
                          </button>

                          {!isCurrent && (
                            <button
                              type="button"
                              disabled={rollbackMutation.isPending}
                              onClick={() =>
                                rollbackMutation.mutate({
                                  id,
                                  useCase: useCaseId,
                                  data: { baseVersion, version: ver.version },
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-accent px-3 py-1 text-xs font-extrabold text-white hover:bg-accent-hover"
                            >
                              <RotateCcw className="size-3" />
                              Rollback
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 text-xs text-muted flex items-center gap-4">
                        <span>By: {ver.author?.name ?? "System"}</span>
                        <span>Time: {fmtLocalTime(ver.createdAt)} {siteZoneLabel()}</span>
                      </div>

                      {ver.note && (
                        <p className="mt-1 text-xs font-medium text-ink-2 italic">
                          &quot;{ver.note}&quot;
                        </p>
                      )}

                      {/* Version Diff View */}
                      {isSelected && versionDetailQuery.data && (
                        <div className="mt-3 rounded-xl border border-line bg-forest-dark p-3 text-xs font-mono text-[#e1e3ee]">
                          <div className="text-[11px] font-bold text-muted mb-2">
                            Changes from the previous version:
                          </div>
                          {versionDetailQuery.data.changes && versionDetailQuery.data.changes.length > 0 ? (
                            versionDetailQuery.data.changes.map((ch, idx) => (
                              <div key={idx} className="space-y-0.5">
                                <span className="text-lime">{ch.path}</span>
                                <div className="text-crit">- {JSON.stringify(ch.before)}</div>
                                <div className="text-good">+ {JSON.stringify(ch.after)}</div>
                              </div>
                            ))
                          ) : (
                            <div className="text-muted">No differences recorded.</div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Stale Version Conflict Modal */}
      {staleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,46,0.35)] p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-[0_24px_60px_rgba(27,26,46,0.22)]">
            <div className="flex items-center gap-3 text-gold-ink">
              <AlertCircle className="size-6" />
              <h3 className="text-base font-extrabold text-ink">Version conflict</h3>
            </div>
            <p className="mt-3 text-xs font-semibold text-ink-2 leading-relaxed">
              Someone else updated this camera while you had the page open. Reload the latest version so you don&apos;t overwrite their changes.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStaleModalOpen(false)}
                className="min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReloadLatest}
                className="min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover"
              >
                Reload latest version
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function ZoneEditorPage({ id, useCase: wanted, embedded = false }: { id: string; useCase?: string; embedded?: boolean }) {
  const { me } = useMe();
  const userRole = (me?.role ?? "USER") as Role;

  const cameraQuery = useCamerasGet(id);
  const camera = cameraQuery.data;
  // Which attached use case to edit: `?useCase=` when it is attached, else the camera's primary one.
  const useCaseId =
    camera && wanted && cameraUseCases(camera).some((u) => u.useCase === wanted) ? wanted : camera ? primaryUseCase(camera) : null;
  const configQuery = useCameraConfigActive(id, useCaseId ?? "", { query: { enabled: Boolean(useCaseId) } });
  const usecasesQuery = useUsecasesList();

  const config = configQuery.data;
  const usecase = (usecasesQuery.data ?? []).find((u) => u.id === useCaseId);

  return (
    <RequireRole min="MANAGER">
      {camera && !useCaseId ? (
        <Card>
          <div className="flex flex-col items-center gap-3 py-12 text-center text-sm text-muted">
            This camera has no use case yet, so there are no zones to draw.
            <Link href={`/operational/${encodeURIComponent(id)}`} className="font-extrabold text-accent hover:underline">
              Add a use case
            </Link>
          </div>
        </Card>
      ) : cameraQuery.isLoading || configQuery.isLoading ? (
        <Card>
          <div className="py-12 text-center text-xs font-bold text-muted">Loading zone editor…</div>
        </Card>
      ) : !camera || !config ? (
        <Card>
          <div className="py-12 text-center text-xs font-bold text-crit">
            Camera or configuration not found.
          </div>
        </Card>
      ) : (
        <ZoneEditorInner
          key={`${id}-${useCaseId}-${config.version}`}
          id={id}
          camera={camera}
          initialConfig={config}
          usecase={usecase}
          useCaseId={useCaseId as string}
          userRole={userRole}
          embedded={embedded}
          refetchConfig={() => configQuery.refetch()}
        />
      )}
    </RequireRole>
  );
}
