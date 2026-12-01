// Where each camera sits on the park map (public/taman_safari_map.webp), in percent of the map image.
// The API has no camera coordinates yet, so the positions live here (frontend only):
//   1. CAMERA_POSITIONS: exact spot per camera id. Add one line per camera once its real spot is known.
//   2. AREA_POSITIONS: fallback by the camera's area name; cameras of one area fan out around that spot.
// A camera that matches neither is listed as "belum ditempatkan" under the map.
// NOTE: the spots below are first estimates from the visitor map and still need confirming on site.

export type MapPoint = { x: number; y: number };

export const CAMERA_POSITIONS: Record<string, MapPoint> = {
  // cam_gate_01: { x: 60, y: 95 },
};

const AREA_POSITIONS: { match: RegExp; point: MapPoint }[] = [
  { match: /gerbang|gate|koridor|parkir|bus/i, point: { x: 59, y: 92 } },
  { match: /loket|kasir|cashier|tiket|ticket/i, point: { x: 64, y: 82 } },
  { match: /restoran|restaurant|food|resto|meja/i, point: { x: 59, y: 52 } },
  { match: /wahana|kuda|horse|pony|arena|rodeo/i, point: { x: 61, y: 18 } },
];

const FAN = [
  { dx: 0, dy: 0 },
  { dx: 2.6, dy: -1.6 },
  { dx: -2.6, dy: 1.6 },
  { dx: 2.6, dy: 1.8 },
  { dx: -2.6, dy: -1.8 },
  { dx: 0, dy: 3.2 },
  { dx: 0, dy: -3.2 },
];

export function placeCameras<T extends { id: string; area: string | null; name: string }>(cameras: T[]) {
  const placed: { camera: T; point: MapPoint }[] = [];
  const unplaced: T[] = [];
  const perArea = new Map<number, number>();
  for (const c of cameras) {
    const exact = CAMERA_POSITIONS[c.id];
    if (exact) {
      placed.push({ camera: c, point: exact });
      continue;
    }
    const idx = AREA_POSITIONS.findIndex((a) => a.match.test(c.area ?? "") || a.match.test(c.name));
    if (idx < 0) {
      unplaced.push(c);
      continue;
    }
    const n = perArea.get(idx) ?? 0;
    perArea.set(idx, n + 1);
    const f = FAN[n % FAN.length];
    const base = AREA_POSITIONS[idx].point;
    placed.push({ camera: c, point: { x: base.x + f.dx, y: base.y + f.dy } });
  }
  return { placed, unplaced };
}
