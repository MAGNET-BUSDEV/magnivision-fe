"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import type { Tone } from "@/components/ui";
import { clamp, type GeoPin, type ImagePin, type MapType, type SiteMap } from "./site-map";

export type PinView = { id: string; name: string; tone: Tone; number?: number };

const DOT: Record<Tone, string> = { good: "#12B76A", warn: "#F79009", crit: "#D92D20", off: "#8C90A3", info: "#6E56CF", violet: "#6E56CF" };

export type EditHandlers<P> = {
  /** The camera being placed: a click on the map drops it there. */
  placingId: string | null;
  onPlace: (pin: P) => void;
  onMove: (id: string, pin: P) => void;
};

function Legend() {
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-3 rounded-xl bg-white/[0.92] px-3 py-2 text-[12.5px] font-bold text-ink-2 shadow-[0_6px_18px_rgba(27,26,46,0.14)]">
      {(
        [
          ["good", "Online"],
          ["warn", "Warning"],
          ["crit", "Alert"],
          ["off", "Offline"],
        ] as const
      ).map(([t, l]) => (
        <span key={t} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: DOT[t] }} />
          {l}
        </span>
      ))}
    </div>
  );
}

function PinMark({ v, selected, heading }: { v: PinView; selected: boolean; heading?: number }) {
  const color = DOT[v.tone];
  return (
    <span className="relative grid place-items-center">
      {selected && heading != null && (
        <svg aria-hidden width="96" height="96" viewBox="0 0 96 96" className="pointer-events-none absolute" style={{ transform: `rotate(${heading - 90}deg)` }}>
          <path d="M48 48 L92 26 A48 48 0 0 1 92 70 Z" fill={color} opacity="0.18" />
        </svg>
      )}
      {selected && <span aria-hidden className="absolute size-[52px] rounded-full border-[3px] border-accent" />}
      {v.number ? (
        <span className="grid size-[30px] place-items-center rounded-full text-[13px] font-extrabold text-white shadow-[0_0_0_4px_rgba(255,255,255,0.95),0_6px_14px_rgba(27,26,46,0.25)]" style={{ background: color }}>
          {v.number}
        </span>
      ) : (
        <span className="size-[18px] rounded-full shadow-[0_0_0_4px_rgba(255,255,255,0.95),0_4px_10px_rgba(27,26,46,0.22)]" style={{ background: color }} />
      )}
    </span>
  );
}

// ── Site plan (uploaded image) ──
export function ImageMap({
  image,
  pins,
  views,
  selectedId,
  onSelect,
  edit,
  height = 620,
  overlay,
}: {
  image: SiteMap["image"];
  pins: Record<string, ImagePin>;
  views: PinView[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  edit?: EditHandlers<ImagePin>;
  height?: number;
  overlay?: ReactNode;
}) {
  const [zoom, setZoom] = useState<number>(0); // 0 = fit the whole image
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const planRef = useRef<HTMLDivElement>(null);

  const ratio = image.width / Math.max(1, image.height);
  const pct = (clientX: number, clientY: number) => {
    const r = planRef.current?.getBoundingClientRect();
    if (!r) return { x: 50, y: 50 };
    return { x: clamp(((clientX - r.left) / r.width) * 100, 0, 100), y: clamp(((clientY - r.top) / r.height) * 100, 0, 100) };
  };

  // Keep the selected pin in view when zooming in.
  useEffect(() => {
    const vp = viewportRef.current;
    const plan = planRef.current;
    const p = selectedId ? pins[selectedId] : null;
    if (!vp || !plan || !p || zoom === 0) return;
    vp.scrollTo({ left: plan.offsetLeft + (p.x / 100) * plan.offsetWidth - vp.clientWidth / 2, top: plan.offsetTop + (p.y / 100) * plan.offsetHeight - vp.clientHeight / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recentre when the zoom or selection changes, not on every pin edit
  }, [zoom, selectedId]);

  const onPinDown = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    if (!edit) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pins[id];
    setDrag({ id, x: p.x, y: p.y, moved: false });
  };
  const onPinMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const p = pct(e.clientX, e.clientY);
    setDrag({ ...drag, ...p, moved: true });
  };
  const onPinUp = (id: string) => {
    if (drag?.moved && edit) edit.onMove(id, { ...pins[id], x: drag.x, y: drag.y });
    else onSelect(id);
    setDrag(null);
  };
  const onPinKey = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (!edit) return;
    const step = e.shiftKey ? 2 : 0.5;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const p = pins[id];
    edit.onMove(id, { ...p, x: clamp(p.x + d[0], 0, 100), y: clamp(p.y + d[1], 0, 100) });
  };

  const planStyle =
    zoom === 0 ? { height: "100%", aspectRatio: `${ratio}`, maxWidth: "100%", margin: "0 auto" } : { width: `${zoom * 100}%`, aspectRatio: `${ratio}` };

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-ink/[0.08] bg-[#EEF0F5] shadow-[0_12px_32px_rgba(27,26,46,0.08)]" style={{ height }}>
      <div ref={viewportRef} className="size-full overflow-auto">
        <div
          ref={planRef}
          className={`relative ${edit?.placingId ? "cursor-crosshair" : ""}`}
          style={planStyle}
          onClick={(e) => {
            if (e.target !== e.currentTarget && !(e.target instanceof HTMLImageElement)) return;
            if (edit?.placingId) edit.onPlace({ ...pct(e.clientX, e.clientY), heading: 90 });
            else onSelect(null);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- the site plan is the user's own upload (data URL) or a static file */}
          <img src={image.url} alt={`Site plan: ${image.name}`} draggable={false} className="block size-full select-none object-contain" />
          {views.map((v) => {
            const base = pins[v.id];
            if (!base) return null;
            const p = drag?.id === v.id ? { ...base, x: drag.x, y: drag.y } : base;
            return (
              <button
                key={v.id}
                type="button"
                aria-label={`${v.name}${v.tone === "crit" ? ", alert" : v.tone === "warn" ? ", warning" : v.tone === "off" ? ", offline" : ""}`}
                aria-pressed={selectedId === v.id}
                onPointerDown={(e) => onPinDown(e, v.id)}
                onPointerMove={onPinMove}
                onPointerUp={() => (edit ? onPinUp(v.id) : undefined)}
                onClick={() => (!edit ? onSelect(v.id) : undefined)}
                onKeyDown={(e) => onPinKey(e, v.id)}
                className={`absolute z-[1] grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-3 focus-visible:outline-[#C3B5F5] ${edit ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-pointer"}`}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
              >
                <PinMark v={v} selected={selectedId === v.id} heading={p.heading} />
                {(selectedId === v.id || v.number) && (
                  <span className="pointer-events-none absolute top-[38px] left-1/2 -translate-x-1/2 rounded-lg bg-ink/[0.85] px-2 py-0.5 text-xs font-extrabold whitespace-nowrap text-white">
                    {v.name}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="absolute right-3 bottom-3 flex flex-col overflow-hidden rounded-xl bg-white shadow-[0_6px_18px_rgba(27,26,46,0.16)]">
        <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, (z || 1) + 0.5))} className="grid size-11 cursor-pointer place-items-center text-ink hover:bg-surface-2">
          <Plus aria-hidden className="size-4" />
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => (z <= 1 ? 0 : z - 0.5))} className="grid size-11 cursor-pointer place-items-center border-t border-ink/[0.08] text-ink hover:bg-surface-2">
          <Minus aria-hidden className="size-4" />
        </button>
        <button type="button" aria-label="Fit the whole map" onClick={() => setZoom(0)} className="grid size-11 cursor-pointer place-items-center border-t border-ink/[0.08] text-ink hover:bg-surface-2">
          <Maximize2 aria-hidden className="size-4" />
        </button>
      </div>
      <Legend />
      {overlay}
    </div>
  );
}

// ── Google Maps ──
// Minimal typing of the Maps JavaScript API parts used here (no extra dependency).
type LatLng = { lat(): number; lng(): number };
type GMapEvent = { latLng?: LatLng };
type GListener = { remove(): void };
type GMap = {
  addListener(ev: string, fn: (e: GMapEvent) => void): GListener;
  getCenter(): LatLng | undefined;
  getZoom(): number | undefined;
  setMapTypeId(t: string): void;
};
type GMarker = { setMap(m: GMap | null): void; addListener(ev: string, fn: (e: GMapEvent) => void): GListener; setPosition(p: { lat: number; lng: number }): void; setIcon(i: unknown): void; setDraggable(d: boolean): void };
type GMaps = {
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => GMap;
  Marker: new (opts: Record<string, unknown>) => GMarker;
  Point: new (x: number, y: number) => unknown;
};

let loader: { key: string; promise: Promise<GMaps> } | null = null;
function loadGoogleMaps(key: string): Promise<GMaps> {
  if (loader && loader.key === key) return loader.promise;
  const promise = new Promise<GMaps>((resolve, reject) => {
    const w = window as unknown as Record<string, unknown> & { google?: { maps?: GMaps } };
    if (w.google?.maps?.Map) return resolve(w.google.maps);
    const cb = `__mvMapsReady${Date.now()}`;
    w[cb] = () => (w.google?.maps ? resolve(w.google.maps) : reject(new Error("Google Maps did not load.")));
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=${cb}`;
    s.async = true;
    s.onerror = () => reject(new Error("Google Maps could not be reached. Check the key and the network."));
    document.head.appendChild(s);
  });
  loader = { key, promise };
  promise.catch(() => {
    loader = null;
  });
  return promise;
}

function markerIcon(maps: GMaps, v: PinView, selected: boolean) {
  const color = DOT[v.tone];
  const r = v.number ? 13 : 8;
  const size = 44;
  const ring = selected ? `<circle cx="22" cy="22" r="20" fill="none" stroke="#6E56CF" stroke-width="3"/>` : "";
  const label = v.number ? `<text x="22" y="27" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="800" fill="#fff">${v.number}</text>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${ring}<circle cx="22" cy="22" r="${r + 4}" fill="#fff"/><circle cx="22" cy="22" r="${r}" fill="${color}"/>${label}</svg>`;
  return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, anchor: new maps.Point(22, 22) };
}

export function GoogleMap({
  config,
  pins,
  views,
  selectedId,
  onSelect,
  edit,
  height = 620,
  onView,
  overlay,
}: {
  config: NonNullable<SiteMap["google"]>;
  pins: Record<string, GeoPin>;
  views: PinView[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  edit?: EditHandlers<GeoPin>;
  height?: number;
  onView?: (center: { lat: number; lng: number }, zoom: number) => void;
  overlay?: ReactNode;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ maps: GMaps; map: GMap } | { error: string } | null>(null);
  const markers = useRef(new Map<string, GMarker>());
  // Handlers change every render; the map listeners read the latest through this ref.
  const latest = useRef({ onSelect, edit, onView, pins });
  useEffect(() => {
    latest.current = { onSelect, edit, onView, pins };
  });

  // Create the map once per key.
  useEffect(() => {
    let cancelled = false;
    const listeners: GListener[] = [];
    if (!config.apiKey) return;
    loadGoogleMaps(config.apiKey)
      .then((maps) => {
        if (cancelled || !elRef.current) return;
        const map = new maps.Map(elRef.current, {
          center: config.center,
          zoom: config.zoom,
          mapTypeId: config.mapType,
          streetViewControl: false,
          fullscreenControl: false,
          clickableIcons: false,
        });
        listeners.push(
          map.addListener("click", (e) => {
            const l = latest.current;
            if (l.edit?.placingId && e.latLng) l.edit.onPlace({ lat: e.latLng.lat(), lng: e.latLng.lng(), heading: 90 });
            else l.onSelect(null);
          }),
          map.addListener("idle", () => {
            const c = map.getCenter();
            const z = map.getZoom();
            if (c && z != null) latest.current.onView?.({ lat: c.lat(), lng: c.lng() }, z);
          }),
        );
        setState({ maps, map });
      })
      .catch((err: Error) => !cancelled && setState({ error: err.message }));
    const current = markers.current;
    return () => {
      cancelled = true;
      listeners.forEach((l) => l.remove());
      current.forEach((m) => m.setMap(null));
      current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the map is created once per key; center/zoom are its starting view
  }, [config.apiKey]);

  useEffect(() => {
    if (state && "map" in state) state.map.setMapTypeId(config.mapType);
  }, [state, config.mapType]);

  // Sync markers with the pins.
  useEffect(() => {
    if (!state || !("map" in state)) return;
    const { maps, map } = state;
    const seen = new Set<string>();
    for (const v of views) {
      const p = pins[v.id];
      if (!p) continue;
      seen.add(v.id);
      let m = markers.current.get(v.id);
      if (!m) {
        m = new maps.Marker({ map, position: { lat: p.lat, lng: p.lng }, title: v.name });
        const id = v.id;
        m.addListener("click", () => latest.current.onSelect(id));
        m.addListener("dragend", (e) => {
          const l = latest.current;
          if (l.edit && e.latLng) l.edit.onMove(id, { ...(l.pins[id] ?? { heading: 90 }), lat: e.latLng.lat(), lng: e.latLng.lng() });
        });
        markers.current.set(v.id, m);
      }
      m.setPosition({ lat: p.lat, lng: p.lng });
      m.setIcon(markerIcon(maps, v, selectedId === v.id));
      m.setDraggable(Boolean(edit));
    }
    for (const [id, m] of markers.current) {
      if (!seen.has(id)) {
        m.setMap(null);
        markers.current.delete(id);
      }
    }
  }, [state, views, pins, selectedId, edit]);

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-ink/[0.08] bg-[#EDEAE3] shadow-[0_12px_32px_rgba(27,26,46,0.08)]" style={{ height }}>
      <div ref={elRef} className={`size-full ${edit?.placingId ? "cursor-crosshair" : ""}`} />
      {(!config.apiKey || (state && "error" in state)) && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <p className="max-w-sm text-sm font-semibold text-ink-2">
            {!config.apiKey ? "Google Maps needs an API key. A manager can add it in Edit map." : (state as { error: string }).error}
          </p>
        </div>
      )}
      {config.apiKey && !state && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm font-semibold text-muted">Loading Google Maps…</div>
      )}
      <Legend />
      {overlay}
    </div>
  );
}

export const MAP_TYPES: { value: MapType; label: string }[] = [
  { value: "roadmap", label: "Map" },
  { value: "satellite", label: "Satellite" },
  { value: "hybrid", label: "Satellite with labels" },
];
