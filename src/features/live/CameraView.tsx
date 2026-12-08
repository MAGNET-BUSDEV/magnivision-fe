'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Bug, Check, ChevronLeft, ChevronRight, LayoutGrid, Maximize, Settings2, X } from 'lucide-react';
import type { CameraViewDto } from '@/api/generated/magniVisionAPI.schemas';
import type { CameraStatus } from '@/contract/web';
import { useUsecasesList } from '@/api/generated/usecases/usecases';
import { useEventsList } from '@/api/generated/events/events';
import { useMe } from '@/auth/AuthProvider';
import { BTN_PRIMARY, BTN_SECONDARY, GLASS_SURFACE, InfoNote, PageHeader, Segmented, SeverityBadge } from '@/components/ui';
import { LiveVideo } from '@/video/LiveVideo';
import { StreamPanel } from '@/features/cameras/StreamPanel';
import { fmtLocalTime, localDayRange, todayLocal } from '@/lib/time';
import { liveHealth } from './LiveTile';
import { cameraUseCases, configErrors, firstConfigError, ucConfigState, readUseCaseLive } from '@/lib/camera-usecases';
import { getUseCaseUi } from '@/usecases/registry';

export interface CameraViewProps {
  /** Open in the debug stream (SUPERADMIN, from the Cameras › Debug tab). */
  initialDebug?: boolean;
  camera: CameraViewDto;
  status: CameraStatus | null | undefined;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  usecaseLabel?: string;
  position?: { index: number; total: number };
}

const HEALTH = {
  on: { label: 'Online', chip: 'bg-good-bg text-good-ink', dot: 'bg-good' },
  lag: { label: 'Paused', chip: 'bg-warn-bg text-gold-ink', dot: 'bg-warn' },
  off: { label: 'Offline', chip: 'bg-off-bg text-ink-2', dot: 'bg-off' },
};

function ago(ms: number | null | undefined) {
  if (!ms) return '—';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return `${s.toFixed(1)} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
}

const CONFIG_LABEL = { saved: 'saved', applied: 'applied', waiting: 'waiting for engine', rejected: 'rejected', none: '—' } as const;

// Focus mode: one camera large with its live state, engine state and today's events.
export function CameraView({ camera, status, onClose, onPrev, onNext, usecaseLabel, position, initialDebug = false }: CameraViewProps) {
  const { me } = useMe();
  const isSuperAdmin = me?.role === 'SUPERADMIN';
  const isManagerOrAbove = me?.role === 'SUPERADMIN' || me?.role === 'MANAGER';

  // Clean video for everyone (contract v0.8: no detection boxes). SUPERADMIN can switch to the engine's annotated
  // debug stream of one use case, a developer view.
  const [isDebug, setIsDebug] = useState(initialDebug);
  const attached = cameraUseCases(camera);
  const enabledUcs = cameraUseCases(camera, true);
  const [debugUc, setDebugUc] = useState<string>(enabledUcs[0]?.useCase ?? attached[0]?.useCase ?? '');
  const canDebug = isSuperAdmin && attached.length > 0;
  const hasBoth = Boolean(camera.liveUrls?.main && camera.liveUrls?.sub);
  const [stream, setStream] = useState<'main' | 'sub'>('main');

  const catalog = useUsecasesList();
  const ucMeta = (id: string) => (catalog.data ?? []).find((u) => u.id === id);
  const events = useEventsList({ ...localDayRange(todayLocal()), cameraIds: camera.id, limit: 5 });

  // Preference when opened: main stream -> sub stream -> 2s still frame
  const main = camera.liveUrls?.main ?? null;
  const sub = camera.liveUrls?.sub ?? null;
  const primaryUrl = hasBoth && stream === 'sub' ? sub : (main ?? sub);
  const fallbackUrl = hasBoth ? (stream === 'sub' ? main : sub) : null;

  const health = liveHealth(status);
  const h = HEALTH[health];
  const rejectedReason = firstConfigError(status);
  const errors = configErrors(status);

  const iconBtn =
    'grid size-11 cursor-pointer place-items-center rounded-xl border border-ink/10 bg-white/[0.72] text-ink hover:bg-white disabled:cursor-default disabled:opacity-40';
  const frame = rejectedReason ? 'shadow-[0_0_0_3px_#d92d20]' : health === 'lag' ? 'shadow-[0_0_0_3px_#f5a524]' : '';
  const videoRef = React.useRef<HTMLDivElement>(null);
  const goFullscreen = () => {
    const el = videoRef.current;
    if (el && document.fullscreenEnabled) void el.requestFullscreen().catch(() => {});
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Cameras', href: '/live' }, { label: camera.name }]}
        title={camera.name}
        subtitle={`${camera.area ?? 'Main area'}, ${usecaseLabel || 'no use case'}.${position ? ` Camera ${position.index} of ${position.total}.` : ''}`}
      >
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>
          <LayoutGrid aria-hidden className="size-[18px]" /> All cameras
        </button>
      </PageHeader>

      <div className="mb-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_374px]">
        {/* Video */}
        <div className="flex min-w-0 flex-col gap-4">
          <div ref={videoRef} className={`relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-[20px] bg-[linear-gradient(160deg,#34314f_0%,#1b1a2e_100%)] ${frame}`}>
            {isDebug && canDebug && debugUc ? (
              // Developer view: the engine's annotated MJPEG for one use case (SUPERADMIN only).
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/media/debug/${encodeURIComponent(camera.id)}/${encodeURIComponent(debugUc)}`}
                alt={`Debug stream ${camera.name}, ${debugUc}`}
                className="size-full object-contain"
              />
            ) : (
              <LiveVideo
                key={primaryUrl ?? 'none'}
                cameraId={camera.id}
                alt={`Camera snapshot ${camera.name}`}
                url={primaryUrl}
                fallbackUrl={fallbackUrl}
                emptyText={health === 'off' ? 'Camera not reporting' : 'Waiting for frames…'}
              />
            )}
            {health !== 'off' && (
              <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-[3px] text-[11px] font-extrabold text-white">
                <span aria-hidden className="size-1.5 rounded-full bg-[#3dd68c]" />
                {isDebug ? 'Debug' : 'Live'}
              </span>
            )}
            <span className="pointer-events-none absolute top-3 right-3">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${h.chip}`}>
                <span aria-hidden className={`size-[7px] rounded-full ${h.dot}`} />
                {rejectedReason ? 'Config rejected' : h.label}
                {status && typeof status.fps === 'number' ? ` · ${status.fps.toFixed(1)} fps` : ''}
              </span>
            </span>
            <span className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col bg-[linear-gradient(180deg,transparent,rgba(0,0,0,0.6))] px-3 pt-5 pb-2.5 text-white">
              <span className="text-[15px] font-extrabold">{camera.name}</span>
              <span className="font-mono text-xs text-[#d7dae0]">{camera.id}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {hasBoth && !isDebug && (
                <Segmented
                  label="Stream"
                  value={stream}
                  onChange={setStream}
                  options={[
                    { value: 'sub', label: 'Sub stream' },
                    { value: 'main', label: 'Main' },
                  ]}
                />
              )}
              {isDebug && canDebug && (
                <label className="inline-flex items-center gap-2 text-sm font-bold text-ink-2">
                  Debug use case
                  <select
                    value={debugUc}
                    onChange={(e) => setDebugUc(e.target.value)}
                    className="min-h-10 rounded-xl border border-ink/10 bg-white/80 px-3 text-sm font-bold text-ink"
                  >
                    {attached.map((u) => (
                      <option key={u.useCase} value={u.useCase}>
                        {ucMeta(u.useCase)?.label ?? u.useCase}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onPrev} disabled={!onPrev} aria-label="Previous camera" className={iconBtn}>
                <ChevronLeft aria-hidden className="size-[18px]" />
              </button>
              <button type="button" onClick={onNext} disabled={!onNext} aria-label="Next camera" className={iconBtn}>
                <ChevronRight aria-hidden className="size-[18px]" />
              </button>
              <button type="button" onClick={goFullscreen} aria-label="Full screen" className={iconBtn}>
                <Maximize aria-hidden className="size-[18px]" />
              </button>
            </div>
          </div>

          <InfoNote>If video fails to load, the view switches to a still image every 2 seconds.</InfoNote>

        </div>

        {/* Side panel */}
        <aside aria-label="Camera info" className="flex min-w-0 flex-col gap-5">
          <section className={`${GLASS_SURFACE} flex flex-col gap-3.5 rounded-3xl p-[22px]`}>
            <h2 className="text-lg font-extrabold">Now</h2>
            {attached.length === 0 ? (
              <p className="text-sm text-muted">No use case attached to this camera yet.</p>
            ) : !status ? (
              <p className="text-sm text-muted">Camera not reporting.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {attached.map((u) => {
                  const { CardSummary } = getUseCaseUi(u.useCase);
                  return (
                    <div key={u.useCase} className="rounded-2xl border border-ink/[0.06] bg-white/80 p-3.5">
                      <CardSummary useCaseId={u.useCase} useCase={ucMeta(u.useCase)} live={readUseCaseLive(status, u.useCase)} enabled={u.enabled} />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex flex-col gap-2" title="Marking events is coming soon">
              <button type="button" disabled className={`${BTN_PRIMARY} w-full justify-start`}>
                <Check aria-hidden className="size-[18px]" /> Mark resolved
              </button>
              <button type="button" disabled className={`${BTN_SECONDARY} w-full justify-start`}>
                <X aria-hidden className="size-[18px]" /> False alarm
              </button>
              <span className="text-xs font-semibold text-muted">Resolve and false alarm are coming soon.</span>
            </div>
          </section>

          <section className={`${GLASS_SURFACE} flex flex-col gap-2 rounded-3xl p-[22px]`}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Events on this camera</h2>
              <Link href="/events" className="text-sm font-extrabold text-accent hover:underline">
                All
              </Link>
            </div>
            {events.isLoading ? (
              <p className="text-sm text-muted">Loading…</p>
            ) : (events.data?.rows ?? []).length === 0 ? (
              <p className="text-sm text-muted">No events today yet.</p>
            ) : (
              <ul>
                {(events.data?.rows ?? []).map((e) => (
                  <li key={e.id} className="flex items-center gap-3 rounded-xl px-2 py-3 text-sm">
                    <span className="w-11 shrink-0 text-muted tabular-nums">{fmtLocalTime(e.time).slice(0, 5)}</span>
                    <span className="min-w-0 flex-1 truncate font-extrabold capitalize">{e.type.replace(/_/g, ' ')}</span>
                    <SeverityBadge severity={e.severity} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={`${GLASS_SURFACE} flex flex-col gap-1 rounded-3xl p-[22px]`}>
            <h2 className="mb-1.5 text-lg font-extrabold">Camera health</h2>
            <dl className="text-[15px]">
              {[
                ['Engine', status?.state ?? 'OFFLINE'],
                ['Last frame', ago(status?.lastFrameAt)],
                ['FPS', status && typeof status.fps === 'number' ? status.fps.toFixed(1) : '—'],
                ...enabledUcs.map((u) => [
                  `Config · ${ucMeta(u.useCase)?.label ?? u.useCase}`,
                  `v${u.activeVersion}, ${CONFIG_LABEL[ucConfigState(u, status)]}`,
                ]),
                ['Restarts', status?.restarts ?? '—'],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex justify-between gap-3 border-t border-ink/[0.08] py-2.5">
                  <dt className="text-ink-2">{k}</dt>
                  <dd className="text-right font-extrabold">{String(v)}</dd>
                </div>
              ))}
            </dl>
            {errors.map(([uc, err]) => (
              <p key={uc} className="rounded-xl bg-crit-bg px-3 py-2 text-xs font-semibold text-crit-ink">
                {ucMeta(uc)?.label ?? uc}: {err}
              </p>
            ))}
            {(isManagerOrAbove || isSuperAdmin) && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {isManagerOrAbove && (
                  <Link href={`/operational/${encodeURIComponent(camera.id)}`} className={`${BTN_SECONDARY} min-h-10 px-3.5`}>
                    <Settings2 aria-hidden className="size-4" /> Use cases &amp; zones
                  </Link>
                )}
                {canDebug && (
                  <button
                    type="button"
                    aria-pressed={isDebug}
                    onClick={() => setIsDebug(!isDebug)}
                    className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-sm font-extrabold ${
                      isDebug ? 'bg-ink text-white' : 'text-ink-2 hover:bg-white'
                    }`}
                  >
                    <Bug aria-hidden className="size-4" /> Debug mode
                  </button>
                )}
              </div>
            )}
          </section>

          {/* MANAGER & SUPERADMIN: stream info */}
          {isManagerOrAbove && <StreamPanel cameraId={camera.id} />}
        </aside>
      </div>
    </>
  );
}

export default CameraView;
