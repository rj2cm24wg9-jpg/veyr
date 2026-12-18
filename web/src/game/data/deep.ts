/**
 * PROG-02: the Deep. Three caves below the Lanternvein Mine, laid out alike so the way through reads
 * the same in each: a stair down, a first hall with a shrine and a fire, a winding gallery with two
 * side pockets where the ore is, the boss's round chamber, and a stair on down.
 * Local coordinates, as every zone: x across, z from the stair (0) to the far stair (148).
 * Shared by the zone builder (world/zones/deep.ts), the seams (mining.ts) and the spawns (world.ts),
 * so the rock, the ore and the foes always agree.
 */
import type { ZoneId } from "./zones.ts";

export type DeepZone = Extract<ZoneId, "sump" | "wyrm" | "heart">;
export type Circle = { x: number; z: number; r: number };
export type DeepLayout = {
  /** the walkable spine and its half-width */
  path: [number, number][];
  width: number;
  hall: Circle;
  pockets: [Circle, Circle];
  arena: Circle;
};

const S = (k: number, pts: [number, number][]): [number, number][] => pts.map(([x, z]) => [x * k, z]);

export const DEEP: Record<DeepZone, DeepLayout> = {
  sump: {
    path: [[0, -1], [0, 16], [0, 30], [0, 44], [-14, 60], [-10, 76], [12, 88], [6, 102], [0, 120], [0, 149]],
    width: 4.2, hall: { x: 0, z: 30, r: 14 }, pockets: [{ x: -21, z: 64, r: 8 }, { x: 19, z: 88, r: 8 }], arena: { x: 0, z: 120, r: 18 },
  },
  wyrm: {
    path: S(-1, [[0, -1], [0, 16], [0, 30], [0, 44], [-12, 58], [-14, 74], [10, 90], [8, 102], [0, 120], [0, 149]]),
    width: 4.6, hall: { x: 0, z: 30, r: 14 }, pockets: [{ x: 21, z: 66, r: 8 }, { x: -18, z: 92, r: 8 }], arena: { x: 0, z: 120, r: 19 },
  },
  heart: {
    path: [[0, -1], [0, 16], [0, 30], [0, 44], [14, 56], [-6, 70], [-14, 86], [4, 102], [0, 120], [0, 149]],
    width: 4.4, hall: { x: 0, z: 30, r: 14 }, pockets: [{ x: 22, z: 58, r: 8 }, { x: -22, z: 88, r: 8 }], arena: { x: 0, z: 120, r: 20 },
  },
};

function distSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

/** Distance from the spine (metres). */
export function spineDist(l: DeepLayout, x: number, z: number) {
  let d = Infinity;
  for (let i = 0; i < l.path.length - 1; i++) d = Math.min(d, distSeg(x, z, l.path[i][0], l.path[i][1], l.path[i + 1][0], l.path[i + 1][1]));
  return d;
}

/** Walkable, in local coordinates. The tunnel breathes a little wider and narrower along its length. */
export function deepInside(l: DeepLayout, x: number, z: number) {
  if (z < -2 || z > 149.5) return false;
  const w = l.width * (0.85 + 0.25 * Math.sin(z * 0.17) * Math.sin(z * 0.05 + 1));
  if (spineDist(l, x, z) < w) return true;
  for (const c of [l.hall, l.arena, ...l.pockets]) if (Math.hypot(x - c.x, z - c.z) < c.r) return true;
  return false;
}

/** Points just inside a pocket's or the hall's wall, `n` of them spread round from angle `a0` (radians). */
export function rim(c: Circle, n: number, a0: number, spread = Math.PI * 1.2, inset = 1.7): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
    out.push([Math.round((c.x + Math.sin(a) * (c.r - inset)) * 10) / 10, Math.round((c.z + Math.cos(a) * (c.r - inset)) * 10) / 10]);
  }
  return out;
}

/** The angle (atan2(dx, dz)) pointing from the spine out into a pocket: its back wall, where the ore is. */
export function awayAngle(l: DeepLayout, c: Circle) {
  let best = Infinity, bx = 0, bz = 0;
  for (let i = 0; i < l.path.length - 1; i++) {
    const [ax, az] = l.path[i], [qx, qz] = l.path[i + 1];
    for (let t = 0; t <= 1; t += 0.05) {
      const x = ax + (qx - ax) * t, z = az + (qz - az) * t, d = Math.hypot(x - c.x, z - c.z);
      if (d < best) { best = d; bx = x; bz = z; }
    }
  }
  return Math.atan2(c.x - bx, c.z - bz);
}

/** Ore seams on the back walls of the two pockets, and a few more round the hall. */
export function deepSeamSpots(zone: DeepZone, perPocket: number, inHall: number): [number, number][] {
  const l = DEEP[zone];
  const out: [number, number][] = [];
  for (const p of l.pockets) out.push(...rim(p, perPocket, awayAngle(l, p), Math.PI * 1.1));
  if (inHall) out.push(...rim(l.hall, inHall, Math.PI / 2, Math.PI * 0.5), ...rim(l.hall, inHall, -Math.PI / 2, Math.PI * 0.5));
  return out;
}
