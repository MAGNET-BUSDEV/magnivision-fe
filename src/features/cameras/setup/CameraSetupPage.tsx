"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Lock, SlidersHorizontal } from "lucide-react";
import { useCamerasGet, useCamerasList, useCamerasStreamInfo } from "@/api/generated/cameras/cameras";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { useSiteSettingsGet } from "@/api/generated/site-settings/site-settings";
import { useCameraConfigActive } from "@/api/generated/camera-config/camera-config";
import { cameraUseCasesAttach, cameraUseCasesUpdate } from "@/api/generated/camera-use-cases/camera-use-cases";
import type { CameraUseCaseViewDto, CameraViewDto, UseCaseDto } from "@/api/generated/magniVisionAPI.schemas";
import { ApiError } from "@/api/http";
import { RequireRole } from "@/auth/RequireRole";
import { Badge, BTN_PRIMARY, BTN_SECONDARY, Card, GLASS_SURFACE, PageHeader } from "@/components/ui";
import { ZoneEditorPage } from "@/features/cameras/ZoneEditorPage";
import { cameraUseCases } from "@/lib/camera-usecases";
import { useCaseLimit } from "@/lib/limits";
import { schemaDefaults } from "@/lib/schema-defaults";
import { SetupStepper, UseCaseSlots, type SetupStep } from "./SetupStepper";

const stepHref = (id: string, step: SetupStep, useCase?: string) =>
  `/config/cameras/${encodeURIComponent(id)}/setup?step=${step}${useCase ? `&useCase=${encodeURIComponent(useCase)}` : ""}`;

function errText(err: unknown, limit: number, fallback: string) {
  if (err instanceof ApiError) {
    if (err.code === "MAX_USE_CASES_REACHED") return `This camera already runs ${limit} active use cases. Turn one off first.`;
    if (err.code === "USE_CASE_ALREADY_ATTACHED") return "That use case is already on this camera.";
    if (err.statusCode === 403) return "Your role cannot make this change.";
    return err.message || fallback;
  }
  return fallback;
}

function Footer({ back, note, children }: { back?: string; note?: string; children: React.ReactNode }) {
  return (
    <div className={`${GLASS_SURFACE} mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-[18px] py-3.5`}>
      {back ? (
        <Link href={back} className={BTN_SECONDARY}>
          Back
        </Link>
      ) : (
        <span />
      )}
      {note && <span className="text-[13px] text-muted">{note}</span>}
      <div className="flex flex-wrap gap-2.5">{children}</div>
    </div>
  );
}

// ── Step 2: pick use cases, up to the slot limit ──
function UseCasesStep({ camera, catalog, limit, allCameras }: { camera: CameraViewDto; catalog: UseCaseDto[]; limit: number; allCameras: CameraViewDto[] }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const attached = cameraUseCases(camera);
  const attachedIds = new Set(attached.map((u) => u.useCase));
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const streamInfo = useCamerasStreamInfo(camera.id, { query: { retry: false } });

  const streamReady = streamInfo.data?.paths.find((p) => p.ready) ?? null;
  const label = (id: string) => catalog.find((u) => u.id === id)?.label ?? id;
  const used = attached.length + picked.length;
  const full = used >= limit;
  // Suggested: what the other cameras of this area run.
  const sameArea = allCameras.filter((c) => c.id !== camera.id && camera.area && c.area === camera.area);
  const suggested = new Set(sameArea.flatMap((c) => cameraUseCases(c).map((u) => u.useCase)).filter((u) => !attachedIds.has(u)));
  const options = catalog.filter((u) => u.assignable !== false);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length + attached.length < limit ? [...p, id] : p));
  const pickSuggested = () =>
    setPicked((p) => {
      const next = [...p];
      for (const u of options) {
        if (next.length + attached.length >= limit) break;
        if (suggested.has(u.id) && !next.includes(u.id) && u.licensed !== false && !(u.quota != null && u.used >= u.quota)) next.push(u.id);
      }
      return next;
    });

  const next = async () => {
    setError(null);
    setBusy(true);
    try {
      // Added switched off: nothing runs until the review step turns it on.
      for (const id of picked) {
        const uc = catalog.find((u) => u.id === id);
        await cameraUseCasesAttach(camera.id, { useCase: id, enabled: false, settings: schemaDefaults(uc?.settingsSchema), note: "Added in camera setup" });
      }
      await queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${camera.id}`] });
      void queryClient.invalidateQueries({ queryKey: ["/api/v1/cameras"] });
      void queryClient.invalidateQueries({ queryKey: ["/api/v1/usecases"] });
      router.push(stepHref(camera.id, "zones", picked[0] ?? attached[0]?.useCase));
    } catch (err) {
      setError(errText(err, limit, "Could not add the use cases."));
      void queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${camera.id}`] });
      setPicked([]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <UseCaseSlots names={[...attached.map((u) => label(u.useCase)), ...picked.map(label)]} limit={limit} />
            <p className="text-sm text-muted">
              A camera runs at most {limit} use cases so the AI keeps up in real time. New ones are added switched off until you start them in the last step.
            </p>
          </Card>
          <fieldset className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 2xl:grid-cols-3">
            <legend className="sr-only">Use cases</legend>
            {options.map((u) => {
              const isAttached = attachedIds.has(u.id);
              const isPicked = picked.includes(u.id);
              const quotaFull = u.quota != null && u.used >= u.quota;
              const locked = !isAttached && !isPicked && (u.licensed === false || quotaFull || full);
              const reason = isAttached
                ? "On this camera"
                : u.licensed === false
                  ? "Not in your licence"
                  : quotaFull
                    ? `Quota used up: ${u.used} of ${u.quota} cameras`
                    : full && !isPicked
                      ? "No free slot"
                      : suggested.has(u.id)
                        ? `Used in ${camera.area}`
                        : null;
              const on = isAttached || isPicked;
              return (
                <label
                  key={u.id}
                  className={`relative flex flex-col gap-2.5 rounded-[18px] p-4 transition ${
                    on ? "border-2 border-accent bg-accent/[0.06]" : "border border-ink/10 bg-white"
                  } ${locked || isAttached ? "cursor-not-allowed" : "cursor-pointer hover:-translate-y-0.5"} ${locked ? "opacity-60" : ""}`}
                >
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={on}
                    disabled={locked || isAttached}
                    onChange={() => toggle(u.id)}
                  />
                  <span className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 text-base font-extrabold text-ink">{u.label}</span>
                    {locked ? (
                      <Lock aria-hidden className="size-4 text-muted" />
                    ) : (
                      <span className={`grid size-[26px] place-items-center rounded-lg ${on ? "bg-accent text-white" : "border-[1.5px] border-ink/25"}`}>
                        {on && <Check aria-hidden className="size-4" strokeWidth={2.6} />}
                      </span>
                    )}
                  </span>
                  {u.description && <span className="text-[13.5px] leading-normal text-ink-2">{u.description}</span>}
                  {u.summary.length > 0 && (
                    <span className="text-[12.5px] text-muted">
                      <b className="text-ink-2">Shows:</b> {u.summary.map((s) => s.label).join(" · ")}
                    </span>
                  )}
                  {reason && (
                    <span className="self-start">
                      <Badge tone={isAttached || suggested.has(u.id) ? "info" : "off"}>{reason}</Badge>
                    </span>
                  )}
                  <span className="pointer-events-none absolute inset-0 rounded-[18px] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#C3B5F5]" />
                </label>
              );
            })}
          </fieldset>
        </div>
        <div className="flex flex-col gap-5">
          <Card title="Stream">
            {streamInfo.isLoading ? (
              <p className="text-sm text-muted">Checking the stream…</p>
            ) : streamReady ? (
              <p className="flex items-center gap-2 text-sm font-bold text-good-ink">
                <Check aria-hidden className="size-4" /> Video arriving{streamReady.codecs.length ? ` · ${streamReady.codecs.join(", ")}` : ""}
              </p>
            ) : (
              <p className="text-sm text-ink-2">
                No video yet. You can still pick use cases; check the stream address under{" "}
                <Link href={`/config/cameras/${encodeURIComponent(camera.id)}`} className="font-extrabold text-accent hover:underline">
                  Camera
                </Link>
                .
              </p>
            )}
          </Card>
          {suggested.size > 0 && (
            <Card title={`Suggested for ${camera.area}`}>
              <p className="text-sm leading-normal text-ink-2">
                Other cameras in this area run {[...suggested].map(label).join(" and ")}.
              </p>
              <button type="button" onClick={pickSuggested} disabled={full} className={`${BTN_SECONDARY} self-start`}>
                <Copy aria-hidden className="size-4" /> Pick the same
              </button>
            </Card>
          )}
          <Card title={`When all ${limit} slots are used`}>
            <p className="text-sm leading-normal text-ink-2">
              The other cards lock. To make room, remove a use case on the camera page. Turning one off keeps it, and its zones, in its slot.
            </p>
          </Card>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-crit-bg px-4 py-3 text-sm font-semibold text-crit-ink">
          {error}
        </p>
      )}
      <Footer back={`/config/cameras/${encodeURIComponent(camera.id)}`} note={picked.length ? `${picked.length} new · each gets its own zones next` : undefined}>
        <button type="button" disabled={busy || used === 0} onClick={next} className={BTN_PRIMARY}>
          {busy ? "Adding…" : "Next: zones"}
        </button>
      </Footer>
    </>
  );
}

// One tab of the zones step; the dot says whether its config was ever saved past the defaults.
function ZoneTab({ cameraId, uc, label, on }: { cameraId: string; uc: CameraUseCaseViewDto; label: string; on: boolean }) {
  const cfg = useCameraConfigActive(cameraId, uc.useCase);
  const edited = (cfg.data?.version ?? uc.activeVersion) > 1;
  return (
    <Link
      href={stepHref(cameraId, "zones", uc.useCase)}
      aria-current={on ? "page" : undefined}
      className={`inline-flex min-h-11 items-center gap-2.5 rounded-xl px-4 text-sm font-extrabold whitespace-nowrap ${on ? "bg-ink text-white" : "text-ink-2 hover:bg-white"}`}
    >
      <span aria-hidden className={`size-2 rounded-full ${edited ? "bg-good" : "bg-warn"}`} />
      {label}
      <span className="text-xs font-bold opacity-75">{edited ? "Zones saved" : "Defaults"}</span>
    </Link>
  );
}

// ── Step 3: zones, one tab per use case ──
function ZonesStep({ camera, catalog, current }: { camera: CameraViewDto; catalog: UseCaseDto[]; current?: string }) {
  const attached = cameraUseCases(camera);
  const label = (id: string) => catalog.find((u) => u.id === id)?.label ?? id;
  const active = attached.find((u) => u.useCase === current) ?? attached[0];
  if (!active)
    return (
      <Card>
        <p className="py-8 text-center text-sm text-muted">
          Pick a use case first.{" "}
          <Link href={stepHref(camera.id, "usecases")} className="font-extrabold text-accent hover:underline">
            Back to use cases
          </Link>
        </p>
      </Card>
    );
  const idx = attached.indexOf(active);
  const nextUc = attached[idx + 1];
  return (
    <>
      <nav aria-label="Use case zones" className={`${GLASS_SURFACE} mb-5 flex max-w-full gap-1 self-start overflow-x-auto rounded-2xl p-1`}>
        {attached.map((u) => (
          <ZoneTab key={u.useCase} cameraId={camera.id} uc={u} label={label(u.useCase)} on={u.useCase === active.useCase} />
        ))}
      </nav>
      <ZoneEditorPage key={active.useCase} id={camera.id} useCase={active.useCase} embedded />
      <Footer back={stepHref(camera.id, "usecases")} note={`${idx + 1} of ${attached.length} use cases`}>
        {nextUc ? (
          <Link href={stepHref(camera.id, "zones", nextUc.useCase)} className={BTN_PRIMARY}>
            Next: {label(nextUc.useCase)}
          </Link>
        ) : (
          <Link href={stepHref(camera.id, "review")} className={BTN_PRIMARY}>
            Next: review
          </Link>
        )}
      </Footer>
    </>
  );
}

// ── Step 4: review and switch on ──
function ReviewStep({ camera, catalog, limit }: { camera: CameraViewDto; catalog: UseCaseDto[]; limit: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const attached = cameraUseCases(camera);
  const label = (id: string) => catalog.find((u) => u.id === id)?.label ?? id;
  const [wanted, setWanted] = useState<Record<string, boolean>>(() => Object.fromEntries(attached.map((u) => [u.useCase, true])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      // Turn off first so the slots free up before others turn on.
      const changes = attached.filter((u) => (wanted[u.useCase] ?? u.enabled) !== u.enabled);
      const ordered = [...changes.filter((u) => !wanted[u.useCase]), ...changes.filter((u) => wanted[u.useCase])];
      for (const u of ordered) await cameraUseCasesUpdate(camera.id, u.useCase, { enabled: wanted[u.useCase] });
      await queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${camera.id}`] });
      void queryClient.invalidateQueries({ queryKey: ["/api/v1/cameras"] });
      router.push(`/operational/${encodeURIComponent(camera.id)}`);
    } catch (err) {
      setError(errText(err, limit, "Could not start the use cases."));
      void queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras/${camera.id}`] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className={`${GLASS_SURFACE} min-w-0 overflow-hidden rounded-3xl`}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-[18px] pb-3">
            <h2 className="text-lg font-extrabold text-ink">Use cases on this camera</h2>
            <Badge tone="info">
              {attached.length} of {limit} slots used
            </Badge>
          </div>
          {attached.length === 0 ? (
            <p className="border-t border-ink/[0.07] px-5 py-8 text-center text-sm text-muted">No use case yet.</p>
          ) : (
            <ul>
              {attached.map((u) => {
                const on = wanted[u.useCase] ?? u.enabled;
                return (
                  <li key={u.useCase} className="flex flex-wrap items-center gap-3.5 border-t border-ink/[0.07] px-5 py-4">
                    <span className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
                      <span className="text-[15.5px] font-extrabold text-ink">{label(u.useCase)}</span>
                      <span className="text-[13px] text-muted">
                        Config v{u.activeVersion} · {u.targetFps} fps · {u.enabled ? "running now" : "not started"}
                      </span>
                    </span>
                    <Link href={stepHref(camera.id, "zones", u.useCase)} className="inline-flex min-h-11 items-center gap-1.5 text-[13.5px] font-extrabold text-accent hover:underline">
                      <SlidersHorizontal aria-hidden className="size-4" /> Edit zones
                    </Link>
                    <span className="inline-flex items-center gap-2 text-[13.5px] font-extrabold text-ink-2">
                      Turn on
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={`Turn on ${label(u.useCase)}`}
                        onClick={() => setWanted((w) => ({ ...w, [u.useCase]: !on }))}
                        className={`relative h-7 w-12 cursor-pointer rounded-full transition-colors ${on ? "bg-accent" : "bg-surface-3"}`}
                      >
                        <span className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <Card title="What happens next">
          <ol className="flex list-decimal flex-col gap-2 pl-[18px] text-[13.5px] leading-normal text-ink-2">
            <li>The use cases you turn on start on this camera.</li>
            <li>
              The engine picks up the settings, usually within seconds. The camera page shows <b>Saved</b>, then <b>Applied</b>.
            </li>
            <li>Activity from this camera starts showing on the Overview.</li>
          </ol>
        </Card>
      </div>
      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-crit-bg px-4 py-3 text-sm font-semibold text-crit-ink">
          {error}
        </p>
      )}
      <Footer back={stepHref(camera.id, "zones")} note={`${Object.values(wanted).filter(Boolean).length} will run`}>
        <button type="button" disabled={busy} onClick={start} className={BTN_PRIMARY}>
          {busy ? "Starting…" : "Save and start"}
        </button>
      </Footer>
    </>
  );
}

export function CameraSetupPage({ id, step, useCase }: { id: string; step?: string; useCase?: string }) {
  const cameraQuery = useCamerasGet(id);
  const catalogQuery = useUsecasesList();
  const settingsQuery = useSiteSettingsGet();
  const camerasQuery = useCamerasList();
  const current: SetupStep = step === "zones" || step === "review" ? step : "usecases";
  const camera = cameraQuery.data;
  const catalog = catalogQuery.data ?? [];
  const limit = useCaseLimit(settingsQuery.data?.maxUseCasesPerCamera);

  return (
    <RequireRole min="SUPERADMIN">
      <PageHeader
        crumbs={[
          { label: "Cameras", href: "/config/cameras" },
          { label: camera?.name ?? id, href: `/operational/${encodeURIComponent(id)}` },
          { label: "Set up" },
        ]}
        title="Set up camera"
        subtitle="Pick what the camera's AI should do, draw its zones, then start it."
      >
        <Link href={`/operational/${encodeURIComponent(id)}`} className={BTN_SECONDARY}>
          Exit setup
        </Link>
      </PageHeader>
      <SetupStepper current={current} cameraId={id} />
      {cameraQuery.isLoading || catalogQuery.isLoading ? (
        <p className="py-12 text-center text-sm text-muted">Loading…</p>
      ) : !camera ? (
        <p className="py-12 text-center text-sm text-muted">There is no camera {id}.</p>
      ) : current === "usecases" ? (
        <UseCasesStep camera={camera} catalog={catalog} limit={limit} allCameras={camerasQuery.data ?? []} />
      ) : current === "zones" ? (
        <ZonesStep camera={camera} catalog={catalog} current={useCase} />
      ) : (
        <ReviewStep camera={camera} catalog={catalog} limit={limit} />
      )}
    </RequireRole>
  );
}
