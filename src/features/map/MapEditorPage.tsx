"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Crosshair, Globe, Image as ImageIcon, MapPin, Trash2, Upload, X } from "lucide-react";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { RequireRole } from "@/auth/RequireRole";
import { useStatus } from "@/live";
import { BTN_PRIMARY, BTN_SECONDARY, Card, GLASS_SURFACE, InfoNote, PageHeader } from "@/components/ui";
import { GoogleMap, ImageMap, MAP_TYPES } from "./MapCanvas";
import { pinViews } from "./AreasMap";
import {
  DEFAULT_CENTER,
  DEFAULT_IMAGE,
  imageFileToDataUrl,
  imagePinsFor,
  saveSiteMap,
  useSiteMap,
  type GeoPin,
  type ImagePin,
  type MapSource,
  type MapType,
  type SiteMap,
} from "./site-map";

const INPUT =
  "min-h-11 w-full rounded-xl border border-ink/10 bg-white px-3.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";

const HEADINGS = ["North", "North-east", "East", "South-east", "South", "South-west", "West", "North-west"];
const headingName = (deg: number) => HEADINGS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

function SourceCard({ on, onPick, Icon, title, desc, children }: { on: boolean; onPick: () => void; Icon: typeof Globe; title: string; desc: string; children?: React.ReactNode }) {
  return (
    <div className={`flex flex-col gap-3 rounded-[18px] p-4 ${on ? "border-2 border-accent bg-accent/[0.05]" : "border border-ink/10 bg-white"}`}>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="radio" name="map-source" checked={on} onChange={onPick} className="mt-1 size-[18px] shrink-0 accent-[#6e56cf]" />
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#ECE8FB] text-accent">
          <Icon className="size-5" />
        </span>
        <span className="flex flex-col gap-0.5">
          <span className="text-base font-extrabold text-ink">{title}</span>
          <span className="text-[13.5px] leading-normal text-ink-2">{desc}</span>
        </span>
      </label>
      {on && children}
    </div>
  );
}

function Editor({ saved }: { saved: SiteMap }) {
  const router = useRouter();
  const camerasQuery = useCamerasList();
  const { cameras: status } = useStatus();
  const cameras = camerasQuery.data ?? [];
  // A working copy; nothing changes for other viewers until Save.
  const [draft, setDraft] = useState<SiteMap>(() => ({ ...saved, imagePins: imagePinsFor(saved, cameras), google: saved.google }));
  const [seeded, setSeeded] = useState(cameras.length > 0);
  const [dirty, setDirty] = useState(false);
  const [placingId, setPlacingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const viewRef = useRef<{ center: { lat: number; lng: number }; zoom: number } | null>(null);

  // The estimated spots need the camera list; take them once it arrives (only for a map never saved).
  if (!seeded && cameras.length > 0) {
    setSeeded(true);
    setDraft((d) => ({ ...d, imagePins: imagePinsFor(saved, cameras) }));
  }

  const update = (fn: (d: SiteMap) => SiteMap) => {
    setDraft(fn);
    setDirty(true);
  };
  const source = draft.source;
  const google = draft.google ?? { apiKey: "", center: DEFAULT_CENTER, zoom: 16, mapType: "satellite" as MapType };
  const pinsOf = (d: SiteMap): Record<string, ImagePin | GeoPin> => (d.source === "google" ? d.googlePins : d.imagePins);
  const pins = pinsOf(draft);
  const placed = cameras.filter((c) => pins[c.id]);
  const unplaced = cameras.filter((c) => !pins[c.id]);
  const views = pinViews(cameras, status);
  const selected = selectedId && pins[selectedId] ? { id: selectedId, pin: pins[selectedId], cam: cameras.find((c) => c.id === selectedId) } : null;

  const setPin = (id: string, pin: ImagePin | GeoPin) =>
    update((d) => (d.source === "google" ? { ...d, googlePins: { ...d.googlePins, [id]: pin as GeoPin } } : { ...d, imagePins: { ...d.imagePins, [id]: pin as ImagePin } }));
  const removePin = (id: string) =>
    update((d) => {
      const next = { ...pinsOf(d) };
      delete next[id];
      return d.source === "google" ? { ...d, googlePins: next as Record<string, GeoPin> } : { ...d, imagePins: next as Record<string, ImagePin> };
    });

  const edit = {
    placingId,
    onPlace: (pin: ImagePin | GeoPin) => {
      if (!placingId) return;
      setPin(placingId, pin);
      setSelectedId(placingId);
      setPlacingId(null);
    },
    onMove: (id: string, pin: ImagePin | GeoPin) => setPin(id, pin),
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const img = await imageFileToDataUrl(file);
      // A new plan means new spots: pins of the old plan no longer match.
      update((d) => ({ ...d, source: "image", image: { url: img.url, width: img.width, height: img.height, name: file.name }, imagePins: {} }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const save = () => {
    setError(null);
    try {
      saveSiteMap({ ...draft, google: draft.source === "google" || draft.google ? google : null });
      setDirty(false);
      router.push("/operational?view=map");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const changeSource = (s: MapSource) => {
    update((d) => ({ ...d, source: s, google: s === "google" ? (d.google ?? google) : d.google }));
    setSelectedId(null);
    setPlacingId(null);
  };

  const setGoogle = (patch: Partial<typeof google>) => update((d) => ({ ...d, google: { ...google, ...patch } }));

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card title="1. Map background" subtitle="Pick one. Pins on each background are kept apart, so you can switch back.">
            <SourceCard
              on={source === "image"}
              onPick={() => changeSource("image")}
              Icon={ImageIcon}
              title="Upload a site plan"
              desc="Best inside the park: your own plan shows paths, counters and rides the way staff know them."
            >
              <div className="flex items-center gap-3 rounded-[14px] border-[1.5px] border-dashed border-accent/45 bg-white/70 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- preview of the chosen plan */}
                <img src={draft.image.url} alt="" className="h-10 w-14 shrink-0 rounded-lg border border-ink/10 object-cover" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[13.5px] font-extrabold text-ink">{draft.image.name}</span>
                  <span className="text-xs text-muted">
                    {draft.image.width} × {draft.image.height} px
                  </span>
                </span>
                <label className={`${BTN_SECONDARY} min-h-10 px-3 text-[13px]`}>
                  <Upload aria-hidden className="size-4" />
                  {uploading ? "Reading…" : "Replace"}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
                </label>
              </div>
              <span className="text-xs text-muted">PNG, JPG, WebP or SVG. A site plan, floor plan or aerial photo.</span>
              {draft.image.url !== DEFAULT_IMAGE.url && (
                <button
                  type="button"
                  onClick={() => update((d) => ({ ...d, image: DEFAULT_IMAGE, imagePins: {} }))}
                  className="self-start text-[13px] font-extrabold text-accent hover:underline"
                >
                  Use the Taman Safari visitor map again
                </button>
              )}
            </SourceCard>
            <SourceCard
              on={source === "google"}
              onPick={() => changeSource("google")}
              Icon={Globe}
              title="Use Google Maps"
              desc="Best across several sites or outdoor areas: real streets and satellite view."
            >
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-extrabold text-ink">Google Maps API key</span>
                <input value={google.apiKey} onChange={(e) => setGoogle({ apiKey: e.target.value.trim() })} placeholder="AIza…" className={`${INPUT} font-mono`} />
                <span className="text-xs text-muted">A browser key with Maps JavaScript API on. Restrict it to this site&apos;s address.</span>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-extrabold text-ink">Map style</span>
                <select value={google.mapType} onChange={(e) => setGoogle({ mapType: e.target.value as MapType })} className={INPUT}>
                  {MAP_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={!google.apiKey}
                onClick={() => viewRef.current && setGoogle({ center: viewRef.current.center, zoom: viewRef.current.zoom })}
                className={`${BTN_SECONDARY} self-start`}
              >
                <Crosshair aria-hidden className="size-4" /> Open on the current view
              </button>
              <span className="text-xs text-muted">Pan and zoom the map to the site, then use this so viewers start there.</span>
            </SourceCard>
          </Card>

          <Card title="2. Place cameras" subtitle="Pick a camera, then click its spot on the map. Drag a pin to move it.">
            {camerasQuery.isLoading ? (
              <p className="text-sm text-muted">Loading cameras…</p>
            ) : (
              <>
                <h3 className="text-[13px] font-extrabold text-muted">Not on the map · {unplaced.length}</h3>
                {unplaced.length === 0 ? (
                  <p className="text-sm text-muted">Every camera is on the map.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {unplaced.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          aria-pressed={placingId === c.id}
                          onClick={() => setPlacingId(placingId === c.id ? null : c.id)}
                          className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left ${
                            placingId === c.id ? "bg-accent text-white" : "border border-dashed border-accent/50 bg-white text-ink hover:bg-accent/[0.05]"
                          }`}
                        >
                          <MapPin aria-hidden className="size-4 shrink-0" />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-[13.5px] font-extrabold">{c.name}</span>
                            <span className={`truncate text-xs ${placingId === c.id ? "text-white/80" : "text-muted"}`}>{c.area ?? c.id}</span>
                          </span>
                          <span className="text-xs font-extrabold">{placingId === c.id ? "Click the map" : "Place"}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <h3 className="mt-2 text-[13px] font-extrabold text-muted">On the map · {placed.length}</h3>
                <ul className="flex flex-col gap-1.5">
                  {placed.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        aria-pressed={selectedId === c.id}
                        onClick={() => setSelectedId(c.id)}
                        className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left ${
                          selectedId === c.id ? "border-2 border-accent bg-accent/[0.05]" : "border border-ink/[0.06] bg-white/60 hover:bg-white"
                        }`}
                      >
                        <MapPin aria-hidden className="size-4 shrink-0 text-muted" />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[13.5px] font-extrabold text-ink">{c.name}</span>
                          <span className="truncate text-xs text-muted">{c.area ?? c.id}</span>
                        </span>
                        <span className="text-xs font-bold text-good-ink">On map</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          {placingId && (
            <InfoNote>
              Click the spot where <b>{cameras.find((c) => c.id === placingId)?.name}</b> hangs.{" "}
              <button type="button" onClick={() => setPlacingId(null)} className="font-extrabold text-accent hover:underline">
                Cancel
              </button>
            </InfoNote>
          )}
          {source === "google" ? (
            <GoogleMap
              config={google}
              pins={draft.googlePins}
              views={views}
              selectedId={selectedId}
              onSelect={setSelectedId}
              edit={edit}
              height={640}
              onView={(center, zoom) => (viewRef.current = { center, zoom })}
            />
          ) : (
            <ImageMap image={draft.image} pins={draft.imagePins} views={views} selectedId={selectedId} onSelect={setSelectedId} edit={edit} height={640} />
          )}
          {selected && (
            <section aria-label="Selected pin" className={`${GLASS_SURFACE} flex flex-wrap items-center gap-4 rounded-[20px] px-5 py-4`}>
              <span className="flex min-w-0 flex-[1_1_160px] flex-col">
                <span className="truncate text-[15px] font-extrabold text-ink">{selected.cam?.name ?? selected.id}</span>
                <span className="text-xs text-muted">Arrow keys nudge the pin; Shift moves it further.</span>
              </span>
              <label className="flex min-w-[220px] flex-[2_1_220px] flex-col gap-1.5">
                <span className="flex justify-between text-[13px] font-extrabold text-ink">
                  <span>Facing</span>
                  <span className="text-accent">
                    {headingName(selected.pin.heading)} · {Math.round(selected.pin.heading)}°
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={selected.pin.heading}
                  onChange={(e) => setPin(selected.id, { ...selected.pin, heading: Number(e.target.value) })}
                  className="w-full accent-[#6e56cf]"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  removePin(selected.id);
                  setSelectedId(null);
                }}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-crit/25 bg-white px-3.5 text-[13px] font-extrabold text-crit-ink hover:bg-crit-bg"
              >
                <Trash2 aria-hidden className="size-4" /> Remove from map
              </button>
              <button type="button" aria-label="Close" onClick={() => setSelectedId(null)} className="grid size-11 cursor-pointer place-items-center rounded-xl text-muted hover:bg-white">
                <X aria-hidden className="size-4" />
              </button>
            </section>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-crit-bg px-4 py-3 text-sm font-semibold text-crit-ink">
          {error}
        </p>
      )}
      <div className={`${GLASS_SURFACE} mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-[18px] py-3.5`}>
        <span className="text-[13.5px] text-muted">
          {dirty ? "Unsaved changes." : "No changes."} The map is kept in this browser until the server supports it.
        </span>
        <span className="flex gap-2.5">
          <Link href="/operational?view=map" className={BTN_SECONDARY}>
            {dirty ? "Discard" : "Back"}
          </Link>
          <button type="button" onClick={save} disabled={!dirty} className={BTN_PRIMARY}>
            Save map
          </button>
        </span>
      </div>
    </>
  );
}

export function MapEditorPage() {
  const saved = useSiteMap();
  return (
    <RequireRole min="MANAGER">
      <PageHeader
        crumbs={[
          { label: "Cameras", href: "/operational" },
          { label: "Map", href: "/operational?view=map" },
          { label: "Edit map" },
        ]}
        title="Edit map"
        subtitle="Choose the map background, then put each camera where it hangs. The map shows on the Areas page."
      />
      {/* Re-mount when another tab saves, so the working copy starts from the newest map. */}
      <Editor key={saved.updatedAt ?? "new"} saved={saved} />
    </RequireRole>
  );
}
