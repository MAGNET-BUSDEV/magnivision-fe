'use client';

import React, { useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Maximize, Search } from 'lucide-react';
import { useCamerasList } from '@/api/generated/cameras/cameras';
import { useUsecasesList } from '@/api/generated/usecases/usecases';
import { useStatus } from '@/live';
import type { CameraStatus } from '@/contract/web';
import type { CameraViewDto } from '@/api/generated/magniVisionAPI.schemas';
import { LiveTile, liveHealth } from './LiveTile';
import { BTN_SECONDARY, GLASS_SURFACE, InfoNote, PageHeader, Segmented } from '@/components/ui';
import { CameraView } from './CameraView';
import { enabledUseCaseIds, firstConfigError } from '@/lib/camera-usecases';
import { CamerasTabs } from '@/components/client';

// Grid density of the tile wall (view preference only, nothing is stored).
const LAYOUTS = [
  { id: '2', label: '2×2', cls: 'grid-cols-1 sm:grid-cols-2' },
  { id: '3', label: '3×3', cls: 'grid-cols-2 xl:grid-cols-3' },
  { id: '4', label: '4×4', cls: 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' },
] as const;
type LayoutId = (typeof LAYOUTS)[number]['id'];

const isProblem = (s: CameraStatus | null | undefined) => liveHealth(s) !== 'on' || Boolean(firstConfigError(s));

export function LivePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeCamId = searchParams.get('cam');
  // Cameras › Debug (SUPERADMIN): pick a camera and it opens on the engine's annotated stream.
  const debug = searchParams.get('debug') === '1';

  const camerasQuery = useCamerasList();
  const usecasesQuery = useUsecasesList();
  const { cameras: liveStatus } = useStatus();

  const [search, setSearch] = useState('');
  const [selectedArea, setSelectedArea] = useState<string>('ALL');
  const [problemsOnly, setProblemsOnly] = useState(false);
  const [layout, setLayout] = useState<LayoutId>('3');
  const wallRef = useRef<HTMLElement>(null);

  const cameras = (camerasQuery.data ?? []).filter((c) => c.enabled);
  const areas = Array.from(new Set(cameras.map((c) => c.area).filter(Boolean))) as string[];
  const usecasesMap = new Map((usecasesQuery.data ?? []).map((u) => [u.id, u.label]));
  // A camera may run several use cases (contract v0.7): list the enabled ones.
  const ucLabel = (cam: CameraViewDto) =>
    enabledUseCaseIds(cam).map((id) => usecasesMap.get(id) ?? id).join(', ') || 'No use case';

  const q = search.trim().toLowerCase();
  const filteredCameras = cameras.filter((cam) => {
    const matchSearch =
      !q ||
      cam.name.toLowerCase().includes(q) ||
      cam.id.toLowerCase().includes(q) ||
      (cam.area ?? '').toLowerCase().includes(q);
    const matchArea = selectedArea === 'ALL' || cam.area === selectedArea;
    return matchSearch && matchArea && (!problemsOnly || isProblem(liveStatus[cam.id]));
  });

  // Problems first (critical/paused/offline), then the rest, as in the mockup.
  const sortedCameras = [...filteredCameras].sort(
    (a, b) => Number(isProblem(liveStatus[b.id])) - Number(isProblem(liveStatus[a.id])),
  );
  const problemCount = cameras.filter((c) => isProblem(liveStatus[c.id])).length;

  const online = cameras.filter((c) => liveStatus[c.id]).length;
  const activeCamera = activeCamId ? cameras.find((c) => c.id === activeCamId) : null;
  const open = (id: string) => router.push(`/live?cam=${encodeURIComponent(id)}${debug ? '&debug=1' : ''}`);

  const goFullscreen = () => {
    const el = wallRef.current;
    if (el && document.fullscreenEnabled) void el.requestFullscreen().catch(() => {});
  };

  if (activeCamera) {
    const i = cameras.findIndex((c) => c.id === activeCamera.id);
    const step = (d: number) => open(cameras[(i + d + cameras.length) % cameras.length].id);
    return (
      <CameraView
        key={activeCamera.id}
        camera={activeCamera}
        status={liveStatus[activeCamera.id]}
        usecaseLabel={ucLabel(activeCamera)}
        position={{ index: i + 1, total: cameras.length }}
        onPrev={cameras.length > 1 ? () => step(-1) : undefined}
        onNext={cameras.length > 1 ? () => step(1) : undefined}
        onClose={() => router.push(debug ? '/live?debug=1' : '/live')}
        initialDebug={debug}
      />
    );
  }

  return (
    <>
      <CamerasTabs />
      <PageHeader
        title="Live cameras"
        subtitle={
          camerasQuery.isLoading
            ? 'Loading cameras…'
            : `${cameras.length} cameras, ${online} reporting. Cameras with issues come first.`
        }
      />

      <div className="mb-5 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap gap-2">
            <Segmented
              label="Show"
              value={problemsOnly ? 'issues' : 'all'}
              onChange={(v) => setProblemsOnly(v === 'issues')}
              options={[
                { value: 'all', label: `All ${cameras.length}` },
                { value: 'issues', label: `Issues ${problemCount}` },
              ]}
            />
            <Segmented
              label="Filter area"
              value={selectedArea}
              onChange={setSelectedArea}
              options={[{ value: 'ALL', label: 'All areas' }, ...areas.map((a) => ({ value: a, label: a }))]}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-[42px] w-full items-center gap-2 rounded-xl border border-ink/[0.06] bg-white/[0.65] px-3 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25 sm:w-56">
              <Search aria-hidden className="size-4 shrink-0 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cameras"
                aria-label="Search cameras"
                className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-ink outline-none placeholder:text-muted"
              />
            </label>
            <Segmented label="Layout" value={layout} onChange={setLayout} options={LAYOUTS.map((l) => ({ value: l.id, label: l.label }))} />
            <button type="button" onClick={goFullscreen} className={`${BTN_SECONDARY} min-h-[42px]`}>
              <Maximize aria-hidden className="size-[18px]" /> Full screen
            </button>
          </div>
        </div>

        <InfoNote>
          {debug
            ? 'Debug view: pick a camera to open the engine’s annotated stream of one of its use cases.'
            : 'Cameras with issues always come first with a coloured frame. Click a camera for focus mode.'}
        </InfoNote>

        <section ref={wallRef} aria-label="Camera feeds" className="min-w-0">
          {sortedCameras.length > 0 ? (
            <div className={`grid gap-3.5 ${LAYOUTS.find((l) => l.id === layout)!.cls}`}>
              {sortedCameras.map((cam) => (
                <LiveTile
                  key={cam.id}
                  camera={cam}
                  status={liveStatus[cam.id]}
                  usecaseLabel={ucLabel(cam)}
                  onClick={() => open(cam.id)}
                />
              ))}
            </div>
          ) : (
            <div className={`${GLASS_SURFACE} rounded-3xl py-16 text-center text-sm font-semibold text-muted`}>
              {camerasQuery.isLoading
                ? 'Loading cameras…'
                : problemsOnly
                  ? 'No cameras with problems right now.'
                  : 'No active cameras match your search.'}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

export default LivePage;
