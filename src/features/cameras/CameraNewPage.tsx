"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Save, AlertCircle, Info, CheckCircle2 } from "lucide-react";
import { useCamerasCreate } from "@/api/generated/cameras/cameras";
import { RequireRole } from "@/auth/RequireRole";
import { PageHeader, Card } from "@/components/ui";
import { ApiError } from "@/api/http";
import type { CreateCameraDto, SourceType, StreamChoice } from "@/api/generated/magniVisionAPI.schemas";
import { SetupStepper } from "@/features/cameras/setup/SetupStepper";

// Step 1 of camera setup: the camera and its stream. Use cases, zones and starting follow in the setup wizard.
export function CameraNewPage() {
  const router = useRouter();

  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [sourceType, setSourceType] = useState<SourceType>("RTSP");
  const [mainStreamUrl, setMainStreamUrl] = useState("");
  const [subStreamUrl, setSubStreamUrl] = useState("");
  const [engineGroup, setEngineGroup] = useState("default");
  const [targetFps, setTargetFps] = useState(15);
  const [inferenceStream, setInferenceStream] = useState<StreamChoice>("MAIN");
  const [auditCamera, setAuditCamera] = useState(false);

  // Recording
  const [recordingEnabled, setRecordingEnabled] = useState(false);
  const [retentionDays, setRetentionDays] = useState(30);
  const [clipBeforeSec, setClipBeforeSec] = useState(5);
  const [clipAfterSec, setClipAfterSec] = useState(15);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  const createMutation = useCamerasCreate({
    mutation: {
      onSuccess: (data) => {
        router.push(`/config/cameras/${encodeURIComponent(data.id)}/setup?step=usecases`);
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          if (err.errors && err.errors.length > 0) {
            const errs: Record<string, string> = {};
            for (const item of err.errors) {
              const key = item.path.replace(/^\//, "").replace(/\//g, ".");
              errs[key] = item.message;
            }
            setFieldErrors(errs);
            setGeneralError(err.message || "Some fields in the form are not valid.");
          } else {
            setGeneralError(err.message || "Could not create the camera.");
          }
        } else {
          setGeneralError("Something went wrong while creating the camera.");
        }
      },
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError(null);

    const payload: CreateCameraDto = {
      id: id.trim(),
      name: name.trim(),
      area: area.trim() ? area.trim() : null,
      sourceType,
      mainStreamUrl: mainStreamUrl.trim(),
      subStreamUrl: subStreamUrl.trim() ? subStreamUrl.trim() : null,
      engineGroup: engineGroup.trim() ? engineGroup.trim() : "default",
      targetFps: Number(targetFps),
      inferenceStream,
      auditCamera,
      // Use cases are picked in the next step of the setup.
      useCases: [],
      recording: {
        enabled: recordingEnabled,
        stream: inferenceStream,
        retentionDays: Number(retentionDays),
        clipBeforeSec: Number(clipBeforeSec),
        clipAfterSec: Number(clipAfterSec),
      },
    };

    createMutation.mutate({ data: payload });
  };

  return (
    <RequireRole min="SUPERADMIN">
      <PageHeader
        crumbs={[{ label: "Cameras", href: "/config/cameras" }, { label: "Set up camera" }]}
        title="Set up camera"
        subtitle="Name the camera and connect its stream. Next you pick what its AI does and draw the zones."
      >
        <Link href="/config/cameras" className="min-h-11 px-2 text-sm leading-[44px] font-extrabold text-ink-2 hover:text-ink">
          Cancel
        </Link>
      </PageHeader>
      <SetupStepper current="camera" />

      {generalError && (
        <div role="alert" className="mb-6 rounded-2xl border border-crit/25 bg-crit-bg p-4 text-xs font-bold text-crit-ink">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-crit" />
            <span>{generalError}</span>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card title="Camera identity and location" subtitle="A unique ID and where the camera sits on the site">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cam-id" className="block text-[13px] font-extrabold text-ink">
                Camera ID <span className="text-crit">*</span>
              </label>
              <p className="mb-1.5 text-[11px] text-muted">Lowercase letters, numbers and underscores (e.g. gate_car_1)</p>
              <input
                id="cam-id"
                type="text"
                required
                pattern="^[a-z][a-z0-9_]{2,63}$"
                value={id}
                onChange={(e) => setId(e.target.value)}
                placeholder="gate_car_1"
                className="w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["id"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["id"]}</p>
              )}
            </div>

            <div>
              <label htmlFor="cam-name" className="block text-[13px] font-extrabold text-ink">
                Camera name <span className="text-crit">*</span>
              </label>
              <p className="mb-1.5 text-[11px] text-muted">A descriptive label (e.g. Car entry gate 1)</p>
              <input
                id="cam-name"
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Car entry gate 1"
                className="w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["name"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["name"]}</p>
              )}
            </div>

            <div>
              <label htmlFor="cam-area" className="block text-[13px] font-extrabold text-ink">
                Area
              </label>
              <p className="mb-1.5 text-[11px] text-muted">Zone or area (e.g. Main gate, Restaurant)</p>
              <input
                id="cam-area"
                type="text"
                maxLength={100}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Main gate"
                className="w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["area"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["area"]}</p>
              )}
            </div>

          </div>
        </Card>

        <Card title="Video stream (RTSP)" subtitle="The camera stream URL (stored encrypted)">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cam-source" className="block text-[13px] font-extrabold text-ink">
                Stream source type
              </label>
              <select
                id="cam-source"
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as SourceType)}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              >
                <option value="RTSP">RTSP (Real-Time Streaming Protocol)</option>
                <option value="MEDIAMTX">MediaMTX Re-stream</option>
                <option value="NX">Network Optix (Nx Witness)</option>
                <option value="FILE">Demo or test video file</option>
              </select>
            </div>

            <div>
              <label htmlFor="cam-engine" className="block text-[13px] font-extrabold text-ink">
                Engine Group
              </label>
              <input
                id="cam-engine"
                type="text"
                pattern="^[a-z0-9_\-]{1,32}$"
                value={engineGroup}
                onChange={(e) => setEngineGroup(e.target.value)}
                placeholder="default"
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["engineGroup"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["engineGroup"]}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cam-mainstream" className="block text-[13px] font-extrabold text-ink">
                Main Stream URL <span className="text-crit">*</span>
              </label>
              <p className="mb-1 text-[11px] text-muted">Example: rtsp://admin:password@192.168.1.100:554/stream1</p>
              <input
                id="cam-mainstream"
                type="text"
                required
                value={mainStreamUrl}
                onChange={(e) => setMainStreamUrl(e.target.value)}
                placeholder="rtsp://admin:password@192.168.1.100:554/stream1"
                className="w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-mono font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["mainStreamUrl"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["mainStreamUrl"]}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cam-substream" className="block text-[13px] font-extrabold text-ink">
                Sub stream URL (optional)
              </label>
              <p className="mb-1 text-[11px] text-muted">A lower-resolution stream for light inference or multi-view grids</p>
              <input
                id="cam-substream"
                type="text"
                value={subStreamUrl}
                onChange={(e) => setSubStreamUrl(e.target.value)}
                placeholder="rtsp://admin:password@192.168.1.100:554/stream2"
                className="w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-mono font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["subStreamUrl"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["subStreamUrl"]}</p>
              )}
            </div>

            <div>
              <label htmlFor="cam-fps" className="block text-[13px] font-extrabold text-ink">
                Target Frame Rate (FPS)
              </label>
              <input
                id="cam-fps"
                type="number"
                min={1}
                max={30}
                value={targetFps}
                onChange={(e) => setTargetFps(Number(e.target.value))}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {fieldErrors["targetFps"] && (
                <p className="mt-1 text-[11px] font-bold text-crit">{fieldErrors["targetFps"]}</p>
              )}
            </div>

            <div>
              <label htmlFor="cam-infstream" className="block text-[13px] font-extrabold text-ink">
                AI inference stream
              </label>
              <select
                id="cam-infstream"
                value={inferenceStream}
                onChange={(e) => setInferenceStream(e.target.value as StreamChoice)}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              >
                <option value="MAIN">MAIN (main stream)</option>
                <option value="SUB">SUB (sub stream, lower resolution)</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="cam-audit"
                checked={auditCamera}
                onChange={(e) => setAuditCamera(e.target.checked)}
                className="size-4 rounded border-line text-forest focus:ring-accent/30"
              />
              <label htmlFor="cam-audit" className="text-xs font-bold text-ink cursor-pointer">
                Mark as a sensitive audit camera (config changes send an audit notice right away)
              </label>
            </div>
          </div>
        </Card>

        <Card
          title="Recording"
          subtitle="Keep video clips when an event is detected"
        >
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-xl bg-violet-100 px-3 py-1.5 text-xs font-bold text-forest">
            <Info className="size-4 shrink-0" />
            <span>Note: recording is fully active from phase 4. The settings are saved for when the engine is ready.</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2 flex items-center gap-2">
              <input
                type="checkbox"
                id="rec-enabled"
                checked={recordingEnabled}
                onChange={(e) => setRecordingEnabled(e.target.checked)}
                className="size-4 rounded border-line text-forest focus:ring-accent/30"
              />
              <label htmlFor="rec-enabled" className="text-xs font-bold text-ink cursor-pointer">
                Record incident clips
              </label>
            </div>

            <div>
              <label htmlFor="rec-retention" className="block text-[13px] font-extrabold text-ink">
                Retention (days)
              </label>
              <input
                id="rec-retention"
                type="number"
                min={1}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="rec-before" className="block text-[13px] font-extrabold text-ink">
                  Clip before (seconds)
                </label>
                <input
                  id="rec-before"
                  type="number"
                  min={0}
                  max={60}
                  value={clipBeforeSec}
                  onChange={(e) => setClipBeforeSec(Number(e.target.value))}
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>
              <div>
                <label htmlFor="rec-after" className="block text-[13px] font-extrabold text-ink">
                  Clip after (seconds)
                </label>
                <input
                  id="rec-after"
                  type="number"
                  min={0}
                  max={120}
                  value={clipAfterSec}
                  onChange={(e) => setClipAfterSec(Number(e.target.value))}
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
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
            disabled={createMutation.isPending}
            className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
          >
            <Save className="size-4" />
            {createMutation.isPending ? "Saving camera…" : "Save and pick use cases"}
          </button>
        </div>
      </form>
    </RequireRole>
  );
}
