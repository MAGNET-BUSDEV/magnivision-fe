import { describe, it, expect } from "vitest";
import { DEFAULT_SITE_MAP, imagePinsFor, parseSiteMap } from "./site-map";

describe("parseSiteMap", () => {
  it("falls back to the default map on missing or broken data", () => {
    expect(parseSiteMap(null)).toBe(DEFAULT_SITE_MAP);
    expect(parseSiteMap("{not json")).toBe(DEFAULT_SITE_MAP);
    expect(parseSiteMap("[]")).toBe(DEFAULT_SITE_MAP);
  });

  it("keeps valid pins and drops broken ones", () => {
    const m = parseSiteMap(
      JSON.stringify({
        source: "google",
        google: { apiKey: "k", center: { lat: 1, lng: 2 }, zoom: 15, mapType: "satellite" },
        imagePins: { a: { x: 10, y: 20 }, b: { x: "bad" } },
        googlePins: { a: { lat: 1, lng: 2, heading: 180 } },
        updatedAt: "2026-12-04T00:00:00Z",
      }),
    );
    expect(m.source).toBe("google");
    expect(m.imagePins).toEqual({ a: { x: 10, y: 20, heading: 90 } });
    expect(m.googlePins.a.heading).toBe(180);
  });

  it("uses the site plan when Google Maps is chosen but not set up", () => {
    expect(parseSiteMap(JSON.stringify({ source: "google" })).source).toBe("image");
  });
});

describe("imagePinsFor", () => {
  const cams = [
    { id: "g1", area: "Gerbang", name: "Gerbang Utama" },
    { id: "x1", area: "Gudang", name: "Gudang" },
  ];
  it("estimates spots by area until the map is saved", () => {
    const pins = imagePinsFor(DEFAULT_SITE_MAP, cams);
    expect(Object.keys(pins)).toEqual(["g1"]);
  });
  it("uses only saved pins once the map is saved", () => {
    expect(imagePinsFor({ ...DEFAULT_SITE_MAP, updatedAt: "x", imagePins: {} }, cams)).toEqual({});
  });
});
