"use client";

import { useState } from "react";
import Link from "next/link";
import { Globe, Image as ImageIcon, Pencil, Video } from "lucide-react";
import type { CameraViewDto, UseCaseDto } from "@/api/generated/magniVisionAPI.schemas";
import type { CameraStatus } from "@/contract/web";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { Badge, BTN_PRIMARY, BTN_SECONDARY, GLASS_SURFACE, type Tone } from "@/components/ui";
import { cameraUseCases, firstConfigError, readUseCaseLive } from "@/lib/camera-usecases";
import { getUseCaseUi } from "@/usecases/registry";
import { GoogleMap, ImageMap, type PinView } from "./MapCanvas";
import { imagePinsFor, useSiteMap, type MapSource } from "./site-map";

export function cameraTone(cam: CameraViewDto, s: CameraStatus | null | undefined): { tone: Tone; label: string } {
  if (!cam.enabled) return { tone: "off", label: "Inactive" };
  if (!s) return { tone: "off", label: "Offline" };
  if (s.state !== "RUNNING") return { tone: "warn", label: "Reconnecting" };
  if (firstConfigError(s)) return { tone: "warn", label: "Config rejected" };
  return { tone: "good", label: "Online" };
}

/** Pins for the cameras: problem cameras get a number (in list order), the rest a plain dot. */
export function pinViews(cameras: CameraViewDto[], status: Record<string, CameraStatus | null>): PinView[] {
  let n = 0;
  return cameras.map((c) => {
    const { tone } = cameraTone(c, status[c.id]);
    return { id: c.id, name: c.name, tone, number: c.enabled && tone !== "good" ? ++n : undefined };
  });
}

function CameraPanel({ cam, status, catalog }: { cam: CameraViewDto; status: CameraStatus | null | undefined; catalog: UseCaseDto[] }) {
  const st = cameraTone(cam, status);
  return (
    <section aria-label={cam.name} className={`${GLASS_SURFACE} flex flex-col gap-3 rounded-3xl p-5`}>
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-lg font-extrabold text-ink">{cam.name}</span>
          <span className="truncate text-[12.5px] text-muted">
            {cam.area ?? "No area"} · <span className="font-mono">{cam.id}</span>
          </span>
        </span>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#34314f_0%,#1b1a2e_100%)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- latest frame from the API */}
        <img src={`/api/v1/cameras/${encodeURIComponent(cam.id)}/frame`} alt={`Latest frame from ${cam.name}`} className="size-full object-cover" />
      </div>
      {cameraUseCases(cam).length === 0 ? (
        <p className="text-sm text-muted">No use case on this camera yet.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {cameraUseCases(cam).map((u) => {
            const { CardSummary } = getUseCaseUi(u.useCase);
            return (
              <div key={u.useCase} className="rounded-[14px] border border-ink/[0.06] bg-white/80 px-3 py-2.5">
                <CardSummary useCaseId={u.useCase} useCase={catalog.find((x) => x.id === u.useCase)} live={readUseCaseLive(status, u.useCase)} enabled={u.enabled} />
              </div>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href={`/operational/${encodeURIComponent(cam.id)}`} className={BTN_PRIMARY}>
          Open camera
        </Link>
        <Link href={`/live?cam=${encodeURIComponent(cam.id)}`} className={BTN_SECONDARY}>
          <Video aria-hidden className="size-4" /> Live
        </Link>
      </div>
    </section>
  );
}

// The map view of the Areas page: the site plan or Google Maps with a pin per camera, and the picked camera beside it.
export function AreasMap({
  cameras,
  status,
  catalog,
  initialCamera,
}: {
  cameras: CameraViewDto[];
  status: Record<string, CameraStatus | null>;
  catalog: UseCaseDto[];
  initialCamera?: string;
}) {
  const map = useSiteMap();
  const { me } = useMe();
  const canEdit = roleAtLeast(me?.role ?? "USER", "MANAGER");
  const [source, setSource] = useState<MapSource | null>(null);
  const shown: MapSource = source ?? (map.source === "google" && map.google ? "google" : "image");
  const imagePins = imagePinsFor(map, cameras);
  const pins = shown === "google" ? map.googlePins : imagePins;
  const views = pinViews(cameras, status);
  const firstProblem = views.find((v) => v.number && pins[v.id])?.id ?? null;
  const [picked, setPicked] = useState<string | null>(initialCamera ?? null);
  const selectedId = picked ?? firstProblem;
  const selected = cameras.find((c) => c.id === selectedId) ?? null;
  const unplaced = cameras.filter((c) => !pins[c.id]).length;

  const switcher =
    map.google && map.google.apiKey ? (
      <div role="group" aria-label="Map background" className="absolute top-3 left-3 z-[2] inline-flex gap-0.5 rounded-[13px] bg-white/[0.92] p-1 shadow-[0_6px_18px_rgba(27,26,46,0.14)]">
        {(
          [
            ["image", "Site plan", ImageIcon],
            ["google", "Google Maps", Globe],
          ] as const
        ).map(([k, l, Icon]) => (
          <button
            key={k}
            type="button"
            aria-pressed={shown === k}
            onClick={() => setSource(k)}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[10px] px-3 text-[13px] ${shown === k ? "bg-ink font-extrabold text-white" : "font-bold text-ink-2 hover:bg-white"}`}
          >
            <Icon aria-hidden className="size-[15px]" />
            {l}
          </button>
        ))}
      </div>
    ) : null;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-[13.5px] text-muted">
          {shown === "google" ? "Google Maps." : map.updatedAt ? `Site plan: ${map.image.name}.` : "Spots are estimated by area until someone places the cameras."} Click a pin to see the camera.
        </span>
        <span className="flex flex-wrap items-center gap-2.5">
          {unplaced > 0 && (
            <span className="text-[13.5px] font-bold text-ink-2">
              {unplaced} camera{unplaced > 1 ? "s" : ""} not on the map
            </span>
          )}
          {canEdit && (
            <Link href="/operational/site-map" className={BTN_SECONDARY}>
              <Pencil aria-hidden className="size-4" /> Edit map
            </Link>
          )}
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {shown === "google" && map.google ? (
          <GoogleMap config={map.google} pins={map.googlePins} views={views} selectedId={selectedId} onSelect={setPicked} overlay={switcher} />
        ) : (
          <ImageMap image={map.image} pins={imagePins} views={views} selectedId={selectedId} onSelect={setPicked} overlay={switcher} />
        )}
        {selected ? (
          <CameraPanel cam={selected} status={status[selected.id]} catalog={catalog} />
        ) : (
          <p className={`${GLASS_SURFACE} rounded-3xl px-5 py-10 text-center text-sm text-muted`}>Pick a pin to see that camera.</p>
        )}
      </div>
    </>
  );
}
