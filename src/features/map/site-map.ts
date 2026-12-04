"use client";

import { useSyncExternalStore } from "react";
import { placeCameras } from "@/usecases/overview/camera-map";

// The site's camera map: a background (an uploaded site plan, or Google Maps) and where each camera sits on it.
//
// The backend has no map endpoints yet, so the map is kept in this browser (localStorage) behind this module. When the
// API lands, only `readStored` / `saveSiteMap` change: pages use `useSiteMap()` and `saveSiteMap()` and nothing else.
// Proposed endpoint: GET/PUT /api/v1/site-map with the `SiteMap` shape below (the image as an uploaded file URL).

export type MapSource = "image" | "google";
export type MapType = "roadmap" | "satellite" | "hybrid";

/** A pin on the site plan: x and y in percent of the image, heading in degrees (0 = up/north, clockwise). */
export type ImagePin = { x: number; y: number; heading: number };
/** A pin on Google Maps. */
export type GeoPin = { lat: number; lng: number; heading: number };

export type SiteMap = {
  source: MapSource;
  image: { url: string; name: string; width: number; height: number };
  google: { apiKey: string; center: { lat: number; lng: number }; zoom: number; mapType: MapType } | null;
  imagePins: Record<string, ImagePin>;
  googlePins: Record<string, GeoPin>;
  /** null until someone saves the map: until then cameras sit at estimated spots by area. */
  updatedAt: string | null;
};

export const DEFAULT_IMAGE = { url: "/taman_safari_map.webp", name: "Taman Safari visitor map", width: 1280, height: 1804 };
// Taman Safari Bogor, Cisarua.
export const DEFAULT_CENTER = { lat: -6.7175, lng: 106.9497 };

export const DEFAULT_SITE_MAP: SiteMap = {
  source: "image",
  image: DEFAULT_IMAGE,
  google: null,
  imagePins: {},
  googlePins: {},
  updatedAt: null,
};

const KEY = "magnivision.siteMap.v1";
const EVENT = "magnivision:site-map";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Reads a stored map, dropping anything malformed instead of failing. */
export function parseSiteMap(raw: string | null): SiteMap {
  if (!raw) return DEFAULT_SITE_MAP;
  try {
    const v = JSON.parse(raw) as unknown;
    if (!isRecord(v)) return DEFAULT_SITE_MAP;
    const img = isRecord(v.image) && typeof v.image.url === "string" ? (v.image as SiteMap["image"]) : DEFAULT_IMAGE;
    const g = isRecord(v.google) && isRecord(v.google.center) ? (v.google as SiteMap["google"]) : null;
    const pins = <T,>(p: unknown, ok: (x: Record<string, unknown>) => boolean): Record<string, T> => {
      const out: Record<string, T> = {};
      if (isRecord(p)) for (const [k, x] of Object.entries(p)) if (isRecord(x) && ok(x)) out[k] = { heading: 90, ...x } as T;
      return out;
    };
    return {
      source: v.source === "google" && g ? "google" : "image",
      image: img,
      google: g,
      imagePins: pins<ImagePin>(v.imagePins, (x) => typeof x.x === "number" && typeof x.y === "number"),
      googlePins: pins<GeoPin>(v.googlePins, (x) => typeof x.lat === "number" && typeof x.lng === "number"),
      updatedAt: typeof v.updatedAt === "string" ? v.updatedAt : null,
    };
  } catch {
    return DEFAULT_SITE_MAP;
  }
}

function readStored(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let cacheRaw: string | null | undefined;
let cacheValue: SiteMap = DEFAULT_SITE_MAP;
function snapshot(): SiteMap {
  const raw = readStored();
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheValue = parseSiteMap(raw);
  }
  return cacheValue;
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVENT, cb);
  };
}

export function useSiteMap(): SiteMap {
  return useSyncExternalStore(subscribe, snapshot, () => DEFAULT_SITE_MAP);
}

/** Saves the map; throws a readable Error when the browser refuses (usually an image too large to keep). */
export function saveSiteMap(map: SiteMap): void {
  const value = { ...map, updatedAt: new Date().toISOString() };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    throw new Error("This browser could not keep the map. Try a smaller site plan image.");
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Pins to show on the site plan: the saved ones, else (map never saved) an estimate by each camera's area. */
export function imagePinsFor<T extends { id: string; area: string | null; name: string }>(map: SiteMap, cameras: T[]): Record<string, ImagePin> {
  if (map.updatedAt) return map.imagePins;
  // The estimate belongs to the bundled visitor map only.
  if (map.image.url !== DEFAULT_IMAGE.url) return {};
  const out: Record<string, ImagePin> = {};
  for (const p of placeCameras(cameras).placed) out[p.camera.id] = { x: p.point.x, y: p.point.y, heading: 90 };
  return out;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Reads an image file and scales it so it fits the browser's storage: longest side 2400 px, JPEG. */
export async function imageFileToDataUrl(file: File): Promise<{ url: string; width: number; height: number }> {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) throw new Error("Use a PNG, JPG, WebP or SVG image.");
  if (file.size > 15 * 1024 * 1024) throw new Error("The image is over 15 MB. Use a smaller one.");
  const src = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("That file is not an image this browser can open."));
    i.src = src;
  });
  const w0 = img.naturalWidth || 1600;
  const h0 = img.naturalHeight || 1000;
  const scale = Math.min(1, 2400 / Math.max(w0, h0));
  const width = Math.round(w0 * scale);
  const height = Math.round(h0 * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot process images.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  let url = canvas.toDataURL("image/jpeg", 0.85);
  if (url.length > 4_000_000) url = canvas.toDataURL("image/jpeg", 0.6);
  if (url.length > 4_000_000) throw new Error("The image is too detailed to keep in this browser. Try a smaller one.");
  return { url, width, height };
}
