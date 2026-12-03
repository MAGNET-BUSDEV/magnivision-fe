"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Bug, ExternalLink, Plus, Settings2, SlidersHorizontal, Trash2, Video } from "lucide-react";
import { useCamerasGet } from "@/api/generated/cameras/cameras";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { useSiteSettingsGet } from "@/api/generated/site-settings/site-settings";
import {
  useCameraUseCasesAttach,
  useCameraUseCasesDetach,
  useCameraUseCasesUpdate,
} from "@/api/generated/camera-use-cases/camera-use-cases";
import type { CameraUseCaseViewDto, CameraViewDto, UseCaseDto } from "@/api/generated/magniVisionAPI.schemas";
import type { CameraStatus } from "@/contract/web";
import { ApiError } from "@/api/http";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { useStatus } from "@/live";
import { BTN_PRIMARY, BTN_SECONDARY, Badge, GLASS_SURFACE, PageHeader, type Tone } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { LiveVideo } from "@/video/LiveVideo";
import { cameraUseCases, readUseCaseLive, readUseCaseStatus, ucConfigState, type ConfigState } from "@/lib/camera-usecases";
import { schemaDefaults } from "@/lib/schema-defaults";
import { getUseCaseUi } from "@/usecases/registry";

const DEFAULT_MAX_USE_CASES = 4;

const CONFIG: Record<ConfigState, { label: string; tone: Tone }> = {
  applied: { label: "Applied", tone: "good" },
  waiting: { label: "Waiting for engine", tone: "info" },
  saved: { label: "Saved", tone: "off" },
  rejected: { label: "Rejected", tone: "crit" },
  none: { label: "No config", tone: "off" },
};

function ago(ms: number | null | undefined) {
  if (!ms) return "—";
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return `${s.toFixed(0)} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
}

function errorText(err: unknown, max: number, fallback: string) {
  if (err instanceof ApiError) {
    if (err.code === "MAX_USE_CASES_REACHED")
      return `This camera already runs ${max} active use cases, the site limit. Turn one off first, or add this one switched off.`;
    if (err.code === "USE_CASE_ALREADY_ATTACHED") return "This use case is already on the camera.";
    if (err.statusCode === 403) return "Your role cannot make this change.";
    return err.message || fallback;
  }
  return fallback;
}

// ── Video: clean live stream for everyone; SUPERADMIN can switch to the engine's annotated debug stream ──
function CameraVideo({ camera, status, debugUc }: { camera: CameraViewDto; status: CameraStatus | null | undefined; debugUc: string | null }) {
  const main = camera.liveUrls?.main ?? null;
  const sub = camera.liveUrls?.sub ?? null;
  return (
    <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-[20px] bg-[linear-gradient(160deg,#34314f_0%,#1b1a2e_100%)]">
      {debugUc ? (
        // eslint-disable-next-line @next/next/no-img-element -- MJPEG debug stream from the engine (SUPERADMIN only)
        <img
          src={`/media/debug/${encodeURIComponent(camera.id)}/${encodeURIComponent(debugUc)}`}
          alt={`Debug stream ${camera.name}, ${debugUc}`}
          className="size-full object-contain"
        />
      ) : (
        <LiveVideo
          key={main ?? sub ?? "none"}
          cameraId={camera.id}
          alt={`Camera snapshot ${camera.name}`}
          url={main ?? sub}
          fallbackUrl={main ? sub : null}
          emptyText={!status ? "Camera not reporting" : "Waiting for frames…"}
        />
      )}
      {status && (
        <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-[3px] text-[11px] font-extrabold text-white">
          <span aria-hidden className={`size-1.5 rounded-full ${debugUc ? "bg-warn" : "bg-[#3dd68c]"}`} />
          {debugUc ? `Debug · ${debugUc}` : "Live"}
        </span>
      )}
    </div>
  );
}

// ── "+ Add use case": the catalog with licence and quota, attached with the schema's default settings ──
function AddUseCaseModal({
  camera,
  catalog,
  activeCount,
  max,
  onClose,
  onAdded,
}: {
  camera: CameraViewDto;
  catalog: UseCaseDto[];
  activeCount: number;
  max: number;
  onClose: () => void;
  onAdded: (useCase: string) => void;
}) {
  const queryClient = useQueryClient();
  const attachedIds = new Set(cameraUseCases(camera).map((u) => u.useCase));
  const atLimit = activeCount >= max;
  const [picked, setPicked] = useState<string | null>(null);
  const [startEnabled, setStartEnabled] = useState(!atLimit);
  const [error, setError] = useState<string | null>(null);

  const attach = useCameraUseCasesAttach({
    mutation: {
      onSuccess: (res) => {
        void queryClient.invalidateQueries({ queryKey: ["/api/v1/cameras"] });
        void queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${camera.id}`] });
        void queryClient.invalidateQueries({ queryKey: ["/api/v1/usecases"] });
        onAdded(res.useCase);
      },
      onError: (err) => {
        setError(errorText(err, max, "Could not add the use case."));
        if (err instanceof ApiError && err.code === "MAX_USE_CASES_REACHED") setStartEnabled(false);
      },
    },
  });

  const options = catalog.filter((u) => u.assignable !== false);
  const pickedUc = options.find((u) => u.id === picked);

  const submit = () => {
    if (!pickedUc) return;
    setError(null);
    attach.mutate({
      id: camera.id,
      data: { useCase: pickedUc.id, enabled: startEnabled, settings: schemaDefaults(pickedUc.settingsSchema), note: "Added from the camera page" },
    });
  };

  return (
    <Modal
      wide
      title="Add a use case"
      subtitle={`${camera.name} runs ${activeCount} of ${max} active use cases.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            Cancel
          </button>
          <button type="button" onClick={submit} disabled={!pickedUc || attach.isPending} className={BTN_PRIMARY}>
            <Plus aria-hidden className="size-4" />
            {attach.isPending ? "Adding…" : "Add use case"}
          </button>
        </>
      }
    >
      {options.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No use cases are available for this site.</p>
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Use case</legend>
          {options.map((u) => {
            const attached = attachedIds.has(u.id);
            const full = u.quota != null && u.used >= u.quota;
            const disabled = attached || u.licensed === false || full;
            const reason = attached ? "On this camera" : u.licensed === false ? "Not licensed" : full ? "Quota used up" : null;
            return (
              <label
                key={u.id}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 transition-colors ${
                  disabled
                    ? "cursor-not-allowed border-ink/[0.06] bg-surface-2/60 opacity-70"
                    : picked === u.id
                      ? "cursor-pointer border-accent bg-accent/[0.06]"
                      : "cursor-pointer border-ink/10 bg-white hover:border-accent/40"
                }`}
              >
                <input
                  type="radio"
                  name="usecase"
                  value={u.id}
                  disabled={disabled}
                  checked={picked === u.id}
                  onChange={() => setPicked(u.id)}
                  className="mt-1 size-4 accent-[#6e56cf]"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-ink">{u.label}</span>
                    <span className="font-mono text-xs text-muted">{u.id}</span>
                    {reason && <Badge tone={attached ? "info" : "off"}>{reason}</Badge>}
                  </span>
                  {u.description && <span className="text-sm text-ink-2">{u.description}</span>}
                  <span className="text-xs font-semibold text-muted">
                    {u.category ? `${u.category} · ` : ""}
                    {u.quota == null ? `${u.used} cameras active · no quota` : `${u.used} of ${u.quota} cameras active`}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
      )}
      <label className="mt-4 flex items-start gap-2.5 text-sm text-ink-2">
        <input type="checkbox" checked={startEnabled} onChange={(e) => setStartEnabled(e.target.checked)} className="mt-0.5 size-4 accent-[#6e56cf]" />
        <span>
          <span className="font-bold text-ink">Turn it on right away</span>
          <br />
          {atLimit
            ? `The camera is at its limit of ${max} active use cases, so this one will be added switched off.`
            : "Settings start from the defaults. Draw its zones after adding it."}
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-2xl bg-crit-bg px-3.5 py-2.5 text-sm font-semibold text-crit-ink">
          {error}
        </p>
      )}
    </Modal>
  );
}

// ── One use case tab: config state, on/off, zones, report, remove, then its camera panel ──
function UseCaseTab({
  camera,
  uc,
  meta,
  status,
  canManage,
  isSuperAdmin,
  max,
  onRemoved,
}: {
  camera: CameraViewDto;
  uc: CameraUseCaseViewDto;
  meta?: UseCaseDto;
  status: CameraStatus | null | undefined;
  canManage: boolean;
  isSuperAdmin: boolean;
  max: number;
  onRemoved: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const ui = getUseCaseUi(uc.useCase);
  const state = ucConfigState(uc, status);
  const ucStatus = readUseCaseStatus(status, uc.useCase);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["/api/v1/cameras"] });
    void queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${camera.id}`] });
    void queryClient.invalidateQueries({ queryKey: ["/api/v1/usecases"] });
  };
  const update = useCameraUseCasesUpdate({
    mutation: {
      onSuccess: () => {
        setError(null);
        refresh();
      },
      onError: (err) => setError(errorText(err, max, "Could not change the use case.")),
    },
  });
  const detach = useCameraUseCasesDetach({
    mutation: {
      onSuccess: () => {
        setConfirmRemove(false);
        refresh();
        onRemoved();
      },
      onError: (err) => setError(errorText(err, max, "Could not remove the use case.")),
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <div className={`${GLASS_SURFACE} flex flex-wrap items-center gap-3 rounded-3xl px-5 py-4`}>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-extrabold text-ink">{meta?.label ?? uc.useCase}</span>
          <span className="text-[13px] text-muted">
            Config v{uc.activeVersion}
            {ucStatus?.appliedVersion != null ? `, engine runs v${ucStatus.appliedVersion}` : ""} · {uc.targetFps} fps target
          </span>
        </span>
        <Badge tone={uc.enabled ? CONFIG[state].tone : "off"}>{uc.enabled ? CONFIG[state].label : "Switched off"}</Badge>
        {canManage && (
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm font-extrabold text-ink-2">
            <span>{uc.enabled ? "On" : "Off"}</span>
            <button
              type="button"
              role="switch"
              aria-checked={uc.enabled}
              aria-label={`${meta?.label ?? uc.useCase} on or off`}
              disabled={update.isPending}
              onClick={() => update.mutate({ id: camera.id, useCase: uc.useCase, data: { enabled: !uc.enabled } })}
              className={`relative h-7 w-12 cursor-pointer rounded-full transition-colors disabled:opacity-50 ${uc.enabled ? "bg-accent" : "bg-surface-3"}`}
            >
              <span className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${uc.enabled ? "translate-x-5" : ""}`} />
            </button>
          </label>
        )}
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {canManage && (
            <Link href={`/config/cameras/${encodeURIComponent(camera.id)}/zones?useCase=${encodeURIComponent(uc.useCase)}`} className={`${BTN_SECONDARY} min-h-10 px-3.5`}>
              <SlidersHorizontal aria-hidden className="size-4" /> Zones &amp; settings
            </Link>
          )}
          <Link href={ui.reportHref} className={`${BTN_SECONDARY} min-h-10 px-3.5`}>
            <ExternalLink aria-hidden className="size-4" /> Report
          </Link>
          {isSuperAdmin && (
            <button type="button" onClick={() => setConfirmRemove(true)} className={`${BTN_SECONDARY} min-h-10 px-3.5 text-crit-ink`}>
              <Trash2 aria-hidden className="size-4" /> Remove
            </button>
          )}
        </div>
      </div>

      {ucStatus?.configError && (
        <p className="rounded-2xl bg-crit-bg px-4 py-3 text-sm font-semibold text-crit-ink">The engine refused this config: {ucStatus.configError}</p>
      )}
      {error && (
        <p role="alert" className="rounded-2xl bg-crit-bg px-4 py-3 text-sm font-semibold text-crit-ink">
          {error}
        </p>
      )}

      {uc.enabled ? (
        <ui.CameraPanel camera={camera} useCaseId={uc.useCase} useCase={meta} status={status ?? null} live={readUseCaseLive(status, uc.useCase)} />
      ) : (
        <p className={`${GLASS_SURFACE} rounded-3xl px-5 py-8 text-center text-sm text-muted`}>
          This use case is switched off. Its zones and settings are kept{canManage ? "; turn it on to start counting again." : "."}
        </p>
      )}

      {confirmRemove && (
        <Modal
          title={`Remove ${meta?.label ?? uc.useCase}?`}
          subtitle={camera.name}
          onClose={() => setConfirmRemove(false)}
          footer={
            <>
              <button type="button" onClick={() => setConfirmRemove(false)} className={BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                disabled={detach.isPending}
                onClick={() => detach.mutate({ id: camera.id, useCase: uc.useCase })}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-crit px-[18px] text-sm font-extrabold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 aria-hidden className="size-4" /> {detach.isPending ? "Removing…" : "Remove"}
              </button>
            </>
          }
        >
          <p className="text-sm text-ink-2">
            Its zones, settings and config versions are deleted. Events and reports already recorded stay. This cannot be undone.
          </p>
        </Modal>
      )}
    </div>
  );
}

export function CameraDetailPage({ id }: { id: string }) {
  const { me } = useMe();
  const role = me?.role ?? "USER";
  const canManage = roleAtLeast(role, "MANAGER");
  const isSuperAdmin = roleAtLeast(role, "SUPERADMIN");

  const cameraQuery = useCamerasGet(id);
  const catalogQuery = useUsecasesList();
  const settingsQuery = useSiteSettingsGet();
  const { cameras: liveStatus } = useStatus();

  const [tab, setTab] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [debug, setDebug] = useState(false);

  const camera = cameraQuery.data;
  const status = liveStatus[id];
  const catalog = catalogQuery.data ?? [];
  const meta = (uc: string) => catalog.find((u) => u.id === uc);
  const max = settingsQuery.data?.maxUseCasesPerCamera ?? DEFAULT_MAX_USE_CASES;

  if (cameraQuery.isLoading) {
    return <p className="py-16 text-center text-sm text-muted">Loading camera…</p>;
  }
  if (!camera) {
    return (
      <>
        <PageHeader crumbs={[{ label: "Areas", href: "/operational" }, { label: id }]} title="Camera not found" />
        <p className="text-sm text-muted">
          There is no camera <span className="font-mono">{id}</span>.{" "}
          <Link href="/operational" className="font-extrabold text-accent hover:underline">
            Back to Areas
          </Link>
        </p>
      </>
    );
  }

  const attached = cameraUseCases(camera);
  const activeCount = cameraUseCases(camera, true).length;
  const current = attached.find((u) => u.useCase === tab) ?? attached.find((u) => u.enabled) ?? attached[0] ?? null;
  const debugUc = isSuperAdmin && debug && current ? current.useCase : null;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Areas", href: "/operational" }, { label: camera.name }]}
        title={camera.name}
        subtitle={`${camera.area ?? "No area"} · ${camera.id}${camera.enabled ? "" : " · inactive"}`}
      >
        <Link href={`/live?cam=${encodeURIComponent(camera.id)}`} className={BTN_SECONDARY}>
          <Video aria-hidden className="size-[18px]" /> Live view
        </Link>
        {canManage && (
          <Link href={`/config/cameras/${encodeURIComponent(camera.id)}`} className={BTN_SECONDARY}>
            <Settings2 aria-hidden className="size-[18px]" /> Camera settings
          </Link>
        )}
      </PageHeader>

      <div className="mb-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-3">
          <CameraVideo camera={camera} status={status} debugUc={debugUc} />
          {isSuperAdmin && current && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={debug}
                onClick={() => setDebug(!debug)}
                className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-sm font-extrabold ${
                  debug ? "bg-ink text-white" : "border border-ink/10 bg-white/70 text-ink-2 hover:bg-white"
                }`}
              >
                <Bug aria-hidden className="size-4" /> Debug view
              </button>
              <span className="text-xs text-muted">Developer view: the engine&apos;s annotated stream for the selected use case.</span>
            </div>
          )}
        </div>

        <section aria-label="Camera health" className={`${GLASS_SURFACE} flex flex-col rounded-3xl p-5`}>
          <h2 className="mb-1.5 text-lg font-extrabold">Camera health</h2>
          <dl className="text-[15px]">
            {[
              ["Engine", camera.enabled ? (status?.state ?? "Offline") : "Inactive"],
              ["Last frame", ago(status?.lastFrameAt)],
              ["FPS", status && typeof status.fps === "number" ? status.fps.toFixed(1) : "—"],
              ["Restarts", status?.restarts ?? "—"],
              ["Use cases", `${activeCount} of ${max} active`],
            ].map(([k, v]) => (
              <div key={String(k)} className="flex justify-between gap-3 border-t border-ink/[0.08] py-2.5">
                <dt className="text-ink-2">{k}</dt>
                <dd className="text-right font-extrabold">{String(v)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section aria-labelledby="uc-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="uc-heading" className="text-xl font-extrabold tracking-[-0.02em] text-ink">
              AI use cases
            </h2>
            <p className="text-sm text-muted">
              What the camera&apos;s models report. {activeCount} of {max} active.
            </p>
          </div>
          {isSuperAdmin && (
            <button type="button" onClick={() => setAdding(true)} className={BTN_PRIMARY}>
              <Plus aria-hidden className="size-4" /> Add use case
            </button>
          )}
        </div>

        {attached.length === 0 ? (
          <p className={`${GLASS_SURFACE} rounded-3xl px-5 py-10 text-center text-sm text-muted`}>
            No use case runs on this camera yet.{isSuperAdmin ? " Add one to start counting." : " Ask a superadmin to add one."}
          </p>
        ) : (
          <>
            <div role="tablist" aria-label="Use cases" className="flex gap-2 overflow-x-auto pb-1">
              {attached.map((u) => {
                const selected = u.useCase === current?.useCase;
                const st = ucConfigState(u, status);
                return (
                  <button
                    key={u.useCase}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setTab(u.useCase)}
                    className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-extrabold whitespace-nowrap ${
                      selected ? "bg-ink text-white" : "border border-ink/10 bg-white/70 text-ink-2 hover:bg-white"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`size-2 rounded-full ${!u.enabled ? "bg-off" : st === "rejected" ? "bg-crit" : st === "applied" ? "bg-good" : "bg-warn"}`}
                    />
                    {meta(u.useCase)?.label ?? u.useCase}
                  </button>
                );
              })}
            </div>
            {current && (
              <div role="tabpanel" aria-label={meta(current.useCase)?.label ?? current.useCase}>
                <UseCaseTab
                  key={current.useCase}
                  camera={camera}
                  uc={current}
                  meta={meta(current.useCase)}
                  status={status}
                  canManage={canManage}
                  isSuperAdmin={isSuperAdmin}
                  max={max}
                  onRemoved={() => setTab(null)}
                />
              </div>
            )}
          </>
        )}
      </section>

      {adding && (
        <AddUseCaseModal
          camera={camera}
          catalog={catalog}
          activeCount={activeCount}
          max={max}
          onClose={() => setAdding(false)}
          onAdded={(uc) => {
            setAdding(false);
            setTab(uc);
          }}
        />
      )}
    </>
  );
}
