"use client";

import { useState } from "react";
import Link from "next/link";
import { CameraTabs } from "@/components/client";
import { Save, Sliders, AlertCircle, Check, Video } from "lucide-react";
import { useCamerasGet, useCamerasUpdate } from "@/api/generated/cameras/cameras";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { RequireRole } from "@/auth/RequireRole";
import { BTN_SECONDARY, PageHeader, Card } from "@/components/ui";
import { ApiError } from "@/api/http";
import type { CameraViewDto, UpdateCameraDto, SourceType, StreamChoice } from "@/api/generated/magniVisionAPI.schemas";

interface CameraEditFormProps {
  id: string;
  camera: CameraViewDto;
  isSuperadmin: boolean;
  usecaseText: string;
}

function CameraEditForm({ id, camera, isSuperadmin, usecaseText }: CameraEditFormProps) {
  const [name, setName] = useState(camera.name ?? "");
  const [area, setArea] = useState(camera.area ?? "");
  const [enabled, setEnabled] = useState(camera.enabled ?? true);

  // Superadmin-only fields
  const [sourceType, setSourceType] = useState<SourceType>(camera.sourceType ?? "RTSP");
  const [mainStreamUrl, setMainStreamUrl] = useState(camera.mainStreamUrl ?? "");
  const [subStreamUrl, setSubStreamUrl] = useState(camera.subStreamUrl ?? "");
  const [engineGroup, setEngineGroup] = useState(camera.engineGroup ?? "default");
  const [targetFps, setTargetFps] = useState(camera.targetFps ?? 15);
  const [inferenceStream, setInferenceStream] = useState<StreamChoice>(camera.inferenceStream ?? "MAIN");
  const [auditCamera, setAuditCamera] = useState(camera.auditCamera ?? false);

  // Recording
  const [recordingEnabled, setRecordingEnabled] = useState(
    camera.recording?.stream !== undefined || false
  );
  // Empty = follow the site setting (sent as null).
  const [retentionDays, setRetentionDays] = useState(
    camera.recording?.retentionDays != null ? String(camera.recording.retentionDays) : ""
  );
  const [evidenceRetentionDays, setEvidenceRetentionDays] = useState(
    camera.recording?.evidenceRetentionDays != null ? String(camera.recording.evidenceRetentionDays) : ""
  );
  const [clipBeforeSec, setClipBeforeSec] = useState(camera.recording?.clipBeforeSec ?? 5);
  const [clipAfterSec, setClipAfterSec] = useState(camera.recording?.clipAfterSec ?? 15);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const updateMutation = useCamerasUpdate({
    mutation: {
      onSuccess: () => {
        setSaveSuccess(true);
        setFieldErrors({});
        setGeneralError(null);
        setTimeout(() => setSaveSuccess(false), 3000);
      },
      onError: (err) => {
        setSaveSuccess(false);
        if (err instanceof ApiError) {
          if (err.code === "ROLE_REQUIRED") {
            setGeneralError("You don't have permission to change this camera's technical settings.");
            if (err.errors) {
              const errs: Record<string, string> = {};
              for (const e of err.errors) {
                errs[e.path.replace(/^\//, "")] = e.message;
              }
              setFieldErrors(errs);
            }
          } else if (err.errors && err.errors.length > 0) {
            const errs: Record<string, string> = {};
            for (const item of err.errors) {
              const key = item.path.replace(/^\//, "").replace(/\//g, ".");
              errs[key] = item.message;
            }
            setFieldErrors(errs);
            setGeneralError(err.message || "Some fields are not valid.");
          } else {
            setGeneralError(err.message || "Could not update the camera.");
          }
        } else {
          setGeneralError("Something went wrong.");
        }
      },
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError(null);

    const payload: UpdateCameraDto = {
      name: name.trim(),
      area: area.trim() ? area.trim() : null,
      enabled,
    };

    if (isSuperadmin) {
      payload.sourceType = sourceType;
      if (mainStreamUrl) payload.mainStreamUrl = mainStreamUrl.trim();
      payload.subStreamUrl = subStreamUrl.trim() ? subStreamUrl.trim() : null;
      payload.engineGroup = engineGroup.trim() ? engineGroup.trim() : "default";
      payload.targetFps = Number(targetFps);
      payload.inferenceStream = inferenceStream;
      payload.auditCamera = auditCamera;
      payload.recording = {
        enabled: recordingEnabled,
        stream: inferenceStream,
        retentionDays: retentionDays.trim() === "" ? null : Number(retentionDays),
        evidenceRetentionDays: evidenceRetentionDays.trim() === "" ? null : Number(evidenceRetentionDays),
        clipBeforeSec: Number(clipBeforeSec),
        clipAfterSec: Number(clipAfterSec),
      };
    }

    updateMutation.mutate({ id, data: payload });
  };

  return (
    <>
      {saveSuccess && (
        <div className="mb-6 inline-flex w-full items-center gap-2 rounded-2xl border border-good/25 bg-good-bg p-4 text-xs font-bold text-good">
          <Check className="size-4 text-good" />
          <span>Camera settings saved.</span>
        </div>
      )}

      {generalError && (
        <div role="alert" className="mb-6 rounded-2xl border border-crit/25 bg-crit-bg p-4 text-xs font-bold text-crit-ink">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-crit" />
            <span>{generalError}</span>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card title="Camera identity" subtitle="Name, area and whether it is active">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-extrabold text-ink">
                Camera ID (permanent)
              </label>
              <div className="mt-1.5 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs font-mono font-bold text-muted">
                {camera.id}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-extrabold text-ink">
                AI use cases
              </label>
              <div className="mt-1.5 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs font-bold text-muted">
                {usecaseText}
              </div>
            </div>

            <div>
              <label htmlFor="edit-name" className="block text-[13px] font-extrabold text-ink">
                Camera name <span className="text-crit">*</span>
              </label>
              <input
                id="edit-name"
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["name"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["name"]}</p>
              )}
            </div>

            <div>
              <label htmlFor="edit-area" className="block text-[13px] font-extrabold text-ink">
                Area
              </label>
              <input
                id="edit-area"
                type="text"
                maxLength={100}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. Main gate"
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["area"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["area"]}</p>
              )}
            </div>

            <div className="sm:col-span-2 flex items-center gap-2 pt-2">
              <input
                id="edit-enabled"
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="size-4 rounded border-line text-forest focus:ring-accent/30"
              />
              <label htmlFor="edit-enabled" className="text-xs font-bold text-ink cursor-pointer">
                Camera active (the AI pipeline runs)
              </label>
            </div>
          </div>
        </Card>

        {/* Superadmin Section */}
        <Card
          title="Stream and engine"
          subtitle={
            isSuperadmin
              ? "RTSP/WebRTC settings and AI engine assignment"
              : "Only a superadmin can change stream settings"
          }
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-extrabold text-ink">
                Source type
              </label>
              <select
                disabled={!isSuperadmin}
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as SourceType)}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              >
                <option value="RTSP">RTSP (Real-Time Streaming Protocol)</option>
                <option value="WEBRTC">WebRTC (WHEP, low latency)</option>
                <option value="STATIC_IMAGE">Static image (mock, testing)</option>
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-extrabold text-ink">
                Engine Group
              </label>
              <input
                disabled={!isSuperadmin}
                type="text"
                value={engineGroup}
                onChange={(e) => setEngineGroup(e.target.value)}
                placeholder="default"
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[13px] font-extrabold text-ink">
                Main Stream URL <span className="text-crit">*</span>
              </label>
              <input
                disabled={!isSuperadmin}
                type="text"
                required
                value={mainStreamUrl}
                onChange={(e) => setMainStreamUrl(e.target.value)}
                placeholder="rtsp://192.168.1.100:554/ch0/main"
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-mono font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["mainStreamUrl"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["mainStreamUrl"]}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[13px] font-extrabold text-ink">
                Sub stream URL (optional)
              </label>
              <input
                disabled={!isSuperadmin}
                type="text"
                value={subStreamUrl}
                onChange={(e) => setSubStreamUrl(e.target.value)}
                placeholder="rtsp://192.168.1.100:554/ch0/sub"
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-mono font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-extrabold text-ink">
                Target Frame Rate (FPS)
              </label>
              <input
                disabled={!isSuperadmin}
                type="number"
                min={1}
                max={60}
                value={targetFps}
                onChange={(e) => setTargetFps(Number(e.target.value))}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-extrabold text-ink">
                Stream for AI inference
              </label>
              <select
                disabled={!isSuperadmin}
                value={inferenceStream}
                onChange={(e) => setInferenceStream(e.target.value as StreamChoice)}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              >
                <option value="MAIN">Main stream (full resolution)</option>
                <option value="SUB">Sub stream (saves bandwidth and compute)</option>
              </select>
            </div>

            <div className="sm:col-span-2 pt-2">
              <div className="flex items-center gap-2">
                <input
                  disabled={!isSuperadmin}
                  id="edit-audit"
                  type="checkbox"
                  checked={auditCamera}
                  onChange={(e) => setAuditCamera(e.target.checked)}
                  className="size-4 rounded border-line text-forest focus:ring-accent/30 disabled:opacity-50"
                />
                <label htmlFor="edit-audit" className="text-xs font-bold text-ink cursor-pointer">
                  Sensitive audit camera (every config change raises an alert in the system log)
                </label>
              </div>
            </div>
          </div>
        </Card>

        {/* Incident Recording */}
        <Card
          title="Incident clip recording"
          subtitle="Video kept from before and after an event, as evidence"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <input
                disabled={!isSuperadmin}
                id="rec-enabled-edit"
                type="checkbox"
                checked={recordingEnabled}
                onChange={(e) => setRecordingEnabled(e.target.checked)}
                className="size-4 rounded border-line text-forest focus:ring-accent/30 disabled:opacity-50"
              />
              <label htmlFor="rec-enabled-edit" className="text-xs font-bold text-ink cursor-pointer">
                Record incident clips
              </label>
            </div>

            <div>
              <label className="block text-[13px] font-extrabold text-ink">
                Retention (days)
              </label>
              <input
                disabled={!isSuperadmin}
                type="number"
                min={1}
                max={3650}
                value={retentionDays}
                placeholder="use site setting"
                onChange={(e) => setRetentionDays(e.target.value)}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-extrabold text-ink">
                Evidence retention (days)
              </label>
              <input
                disabled={!isSuperadmin}
                type="number"
                min={1}
                max={3650}
                value={evidenceRetentionDays}
                placeholder="use site setting"
                onChange={(e) => setEvidenceRetentionDays(e.target.value)}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["recording.evidenceRetentionDays"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["recording.evidenceRetentionDays"]}</p>
              )}
              <p className="mt-1 text-[11px] text-muted">
                Lowering this deletes older evidence clips at the next hourly cleanup.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[13px] font-extrabold text-ink">
                  Clip before (seconds)
                </label>
                <input
                  disabled={!isSuperadmin}
                  type="number"
                  min={0}
                  max={60}
                  value={clipBeforeSec}
                  onChange={(e) => setClipBeforeSec(Number(e.target.value))}
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>
              <div>
                <label className="block text-[13px] font-extrabold text-ink">
                  Clip after (seconds)
                </label>
                <input
                  disabled={!isSuperadmin}
                  type="number"
                  min={0}
                  max={120}
                  value={clipAfterSec}
                  onChange={(e) => setClipAfterSec(Number(e.target.value))}
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>
            </div>
          </div>
        </Card>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            href="/config/cameras"
            className="min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
          >
            <Save className="size-4" />
            {updateMutation.isPending ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </>
  );
}

export function CameraEditPage({ id }: { id: string }) {
  const { me } = useMe();
  const isSuperadmin = roleAtLeast(me?.role ?? "USER", "SUPERADMIN");

  const cameraQuery = useCamerasGet(id);
  const usecasesQuery = useUsecasesList();

  const camera = cameraQuery.data;
  const usecaseText =
    (camera?.useCases ?? [])
      .map((u) => `${(usecasesQuery.data ?? []).find((x) => x.id === u.useCase)?.label ?? u.useCase}${u.enabled ? "" : " (off)"}`)
      .join(", ") || "None attached. Add one on the camera's Areas page.";

  return (
    <RequireRole min="MANAGER">
      <PageHeader
        crumbs={[{ label: "Cameras", href: "/config/cameras" }, { label: camera?.name ?? id }]}
        title={camera?.name ?? id}
        subtitle={`${id}${camera?.area ? `, ${camera.area} area` : ""}${camera?.useCases?.length ? `. ${camera.useCases.length} use case${camera.useCases.length > 1 ? "s" : ""}.` : "."}`}
      >
        <Link href={`/live?cam=${encodeURIComponent(id)}`} className={BTN_SECONDARY}>
          <Video aria-hidden className="size-[18px]" /> View live
        </Link>
      </PageHeader>
      <CameraTabs id={id} />

      {cameraQuery.isLoading ? (
        <Card>
          <div className="py-12 text-center text-xs font-bold text-muted">Loading camera…</div>
        </Card>
      ) : !camera ? (
        <Card>
          <div className="py-12 text-center text-xs font-bold text-crit">Camera not found.</div>
        </Card>
      ) : (
        <CameraEditForm
          key={camera.id}
          id={id}
          camera={camera}
          isSuperadmin={isSuperadmin}
          usecaseText={usecaseText}
        />
      )}
    </RequireRole>
  );
}
