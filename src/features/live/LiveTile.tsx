'use client';

import React from 'react';
import type { CameraViewDto } from '@/api/generated/magniVisionAPI.schemas';
import type { CameraStatus } from '@/contract/web';
import { LiveVideo } from '@/video/LiveVideo';
import { firstConfigError } from '@/lib/camera-usecases';

export interface LiveTileProps {
  camera: CameraViewDto;
  status: CameraStatus | null | undefined;
  onClick?: () => void;
  usecaseLabel?: string;
}

// on = engine running, lag = reporting but not RUNNING, off = not reporting.
export function liveHealth(status: CameraStatus | null | undefined): 'on' | 'lag' | 'off' {
  if (!status) return 'off';
  return status.state === 'RUNNING' ? 'on' : 'lag';
}

const CHIP = {
  on: { label: 'Online', cls: 'bg-good-bg text-good-ink', dot: 'bg-good' },
  lag: { label: 'Paused', cls: 'bg-warn-bg text-gold-ink', dot: 'bg-warn' },
  off: { label: 'Offline', cls: 'bg-off-bg text-ink-2', dot: 'bg-off' },
};

export function LiveTile({ camera, status, onClick, usecaseLabel }: LiveTileProps) {
  // Preference: sub stream -> main stream -> 2s still frame
  const liveUrl = camera.liveUrls?.sub ?? camera.liveUrls?.main ?? null;
  const fallbackUrl = camera.liveUrls?.sub ? (camera.liveUrls?.main ?? null) : null;
  const health = liveHealth(status);
  const chip = CHIP[health];
  const configError = firstConfigError(status);
  // Coloured frame for cameras with issues (mockup): red for a rejected config, amber when paused.
  const frame = configError ? 'shadow-[0_0_0_3px_#d92d20]' : health === 'lag' ? 'shadow-[0_0_0_3px_#f5a524]' : '';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      aria-label={`Open ${camera.name}`}
      className={`group relative aspect-video w-full cursor-pointer overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#34314f_0%,#1b1a2e_100%)] transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-violet-200 focus-visible:outline-none ${frame}`}
    >
      <LiveVideo
        cameraId={camera.id}
        alt={`Camera snapshot ${camera.name}`}
        url={liveUrl}
        fallbackUrl={fallbackUrl}
        emptyText={health === 'off' ? 'Camera not reporting' : 'Waiting for frames…'}
      />
      {health !== 'off' && (
        <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-[3px] text-[11px] font-extrabold text-white">
          <span aria-hidden className="size-1.5 rounded-full bg-[#3dd68c]" />
          Live
          {status && typeof status.fps === 'number' && <span className="font-semibold text-white/80">· {status.fps.toFixed(1)} fps</span>}
        </span>
      )}
      <span className="pointer-events-none absolute top-2.5 right-2.5 flex flex-col items-end gap-1">
        {configError ? (
          <span title={configError} className="inline-flex items-center gap-1.5 rounded-full bg-crit-bg px-2.5 py-1 text-[11px] font-extrabold text-crit-ink">
            <span aria-hidden className="size-[7px] rounded-full bg-crit" />
            Configuration rejected
          </span>
        ) : health !== 'on' ? (
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${chip.cls}`}>
            <span aria-hidden className={`size-[7px] rounded-full ${chip.dot}`} />
            {chip.label}
          </span>
        ) : null}
      </span>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-[linear-gradient(180deg,transparent,rgba(0,0,0,0.6))] px-3 pt-[18px] pb-2.5 text-white">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[13px] font-extrabold">{camera.name}</span>
          <span className="truncate text-xs text-[#d7dae0]">{camera.area ?? usecaseLabel ?? ''}</span>
        </span>
        <span className="shrink-0 truncate rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap">
          {usecaseLabel ?? ''}
        </span>
      </span>
    </div>
  );
}

export default LiveTile;
