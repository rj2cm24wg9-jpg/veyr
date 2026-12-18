/**
 * Where you can walk in the Lanternvein Mine, and how the floor lies. Pure data and maths:
 * the zone builder (zones/mine.ts) draws it, the tests walk it.
 *
 * The old haulage tunnel and its five chambers are unchanged. Two places were added off the
 * rail line, both lit only by what grows there:
 *   The Still Water      an underground lake east of the Deep Gallery, through a short squeeze
 *   The Amethyst Hollow  a small crystal grotto north-west of the Abandoned Cut, up a crawl
 *                        whose mouth sits behind stalagmites
 */
import { Color } from "three";
import { mineCenter, mineWidth } from "../data/mining.ts";
import { clamp, distToPolyline, smoothstep } from "../engine/noise.ts";

export const CHAMBERS = [
  { x: 0, z: 10, r: 5.2, cap: 6.2, name: "The Lantern Room" },
  { x: -7, z: 27, r: 5.8, cap: 7.2, name: "The Abandoned Cut" },
  { x: 7, z: 45, r: 5.4, cap: 7.6, name: "The Cart Hall" },
  { x: -6, z: 64, r: 6.2, cap: 8.4, name: "The Deep Gallery" },
  { x: 5, z: 80, r: 5.8, cap: 6.6, name: "The Dangerous Depths" },
] as const;

export const LAKE = { x: 10.2, z: 66, r: 4.2 } as const;
export const HOLLOW = { x: -12, z: 38.2, r: 2.5 } as const;
/** the squeeze from the haulage tunnel to the lake */
export const LAKE_PASS: readonly (readonly [number, number])[] = [[3.4, 66.2], [5.4, 65.6], [7, 66]];
/** the crawl from the Abandoned Cut up to the hollow */
export const CRAWL: readonly (readonly [number, number])[] = [[-9.2, 31.2], [-11.4, 34.2], [-11.8, 36.6]];

/** The original mine: tunnel, chambers, and the crosscuts joining them. */
function oldWorkings(x: number, z: number) {
  if (Math.abs(x - mineCenter(z)) < mineWidth(z) - 0.3 && z >= 0 && z <= 87) return true;
  for (const c of CHAMBERS) if (Math.hypot(x - c.x, z - c.z) < c.r) return true;
  for (const c of CHAMBERS) {
    const t = Math.max(0, Math.min(1, (z - (c.z - 5)) / 10));
    const cx = mineCenter(z) + (c.x - mineCenter(c.z)) * t;
    if (Math.abs(x - cx) < 2.4 && z > c.z - 5 && z < c.z + 5) return true;
  }
  return false;
}

/** Walkable, in the zone's local coordinates. */
export function mineInside(x: number, z: number) {
  if (oldWorkings(x, z)) return true;
  if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r) return true;
  if (Math.hypot(x - HOLLOW.x, z - HOLLOW.z) < HOLLOW.r) return true;
  return distToPolyline(x, z, LAKE_PASS) < 0.95 || distToPolyline(x, z, CRAWL) < 0.8;
}

/** a squeeze: nothing is stood in these */
export const mineTight = (x: number, z: number) => distToPolyline(x, z, LAKE_PASS) < 2.4 || distToPolyline(x, z, CRAWL) < 2.4;

const slope = (z: number) => -Math.max(0, z - 6) * 0.13;
/** the lake lies level, a hand below the floor of the squeeze that leads to it */
export const LAKE_LEVEL = slope(LAKE.z) - 0.16;

export function mineFloor(x: number, z: number) {
  const d = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (d > LAKE.r + 1.2) return slope(z);
  const basin = slope(LAKE.z) - 0.52 * (1 - smoothstep(LAKE.r * 0.3, LAKE.r * 0.95, d));
  return basin + (slope(z) - basin) * smoothstep(LAKE.r * 0.7, LAKE.r + 1.2, d);
}

/** 0..1 how deep you stand in the lake */
export const mineWater = (x: number, z: number) =>
  Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 0.5 ? clamp((LAKE_LEVEL - mineFloor(x, z)) / 0.3, 0, 1) : 0;

/** How high the rock lets the roof go: chambers vault, the hollow is close, tunnels sit between. */
export function mineHeadroom(x: number, z: number) {
  if (x < -9.4 && z > 31.5 && z < 42) return 3.5;
  let h = 5.4;
  for (const c of CHAMBERS) {
    const k = 1 - smoothstep(c.r * 0.5, c.r + 1.5, Math.hypot(x - c.x, z - c.z));
    h = Math.max(h, 5.4 + (c.cap - 5.4) * k);
  }
  const k = 1 - smoothstep(LAKE.r * 0.5, LAKE.r + 1, Math.hypot(x - LAKE.x, z - LAKE.z));
  return Math.max(h, 5.4 + (7 - 5.4) * k);
}

export const mineRegion = (x: number, z: number) =>
  Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 0.6 ? "lake"
    : Math.hypot(x - HOLLOW.x, z - HOLLOW.z) < HOLLOW.r + 0.4 ? "hollow"
      : z < 26 ? "mouth" : z < 60 ? "galleries" : "deep";

const ROCK = [new Color(0x74665c), new Color(0x5f5a66), new Color(0x4d4868), new Color(0x45566a)];
const rockTmp = new Color();
/**
 * Rock colour by depth (local z) and nearness to the lake. The cave shell asks for points up to
 * 3 m outside the zone bounds, so depth is clamped: z < 0 once indexed ROCK[-1] and the whole
 * zone failed to build. Returns a shared Color; copy it to keep it.
 */
export function mineRock(x: number, z: number): Color {
  const t = clamp(z / 87, 0, 1) * 2, i = Math.min(1, Math.floor(t));
  rockTmp.copy(ROCK[i]).lerp(ROCK[i + 1], t - i);
  const wet = 1 - Math.min(1, Math.hypot(x - LAKE.x, z - LAKE.z) / (LAKE.r + 4));
  return wet > 0 ? rockTmp.lerp(ROCK[3], wet * 0.8) : rockTmp;
}
