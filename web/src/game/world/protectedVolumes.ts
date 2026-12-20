import type { ZoneId } from "../data/zones.ts";
import { distToPolyline } from "../engine/noise.ts";
import { BONE_GATE, BONE_GATE_WALL, CASTLE_DOOR, CITADEL_MESA_BASE, CREEK, PATH_MAIN, RIVER_X } from "./layout.ts";
import { PROTECTED_ANCHORS, type ProtectedAnchor } from "./protectedAnchors.ts";
import { SURFACE_ROADS, type SurfaceRoad } from "./protectedRoads.ts";

export const PROTECTION_MASK_VERSION = 4;

type Vec = [number, number, number];
export type ProtectedEditVolume = { min: Vec; max: Vec };
type Ground = (x: number, z: number) => number;
type Point = readonly [number, number];
type Footprint = { minX: number; minZ: number; maxX: number; maxZ: number };
type AuthoredBase = {
  id: string; zone: ZoneId; x: number; z: number; width: number; depth: number; yaw?: number;
  low: number; high: number; datum: (ground: Ground) => number;
};

const footbridge = PATH_MAIN.reduce((closest, p) =>
  distToPolyline(...p, CREEK) < distToPolyline(...closest, CREEK) ? p : closest);
const bridgeDeckY = (ground: Ground) => Math.max(ground(RIVER_X - 11, 0), ground(RIVER_X + 11, 0)) + 0.35;
const footbridgeY = (ground: Ground) =>
  Math.max(ground(footbridge[0], footbridge[1] - 4.5), ground(footbridge[0], footbridge[1] + 4.5)) + 0.25;

function houseDatum(ground: Ground, x: number, z: number, width: number, depth: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const corners = [-width / 2, width / 2].flatMap((dx) => [-depth / 2, depth / 2].map((dz) =>
    ground(x + c * dx + s * dz, z - s * dx + c * dz)));
  return Math.min(ground(x, z), ...corners);
}

// Overworld figures mirror the authored village plinth, gatehouse and bridge geometry in overworld.ts and village-kit.ts.
const hearthfenHouses = [
  ["home", -12, -13, 6.2, 4.6, Math.PI / 2 + 0.25],
  ["tanic", -11.5, 10, 7, 5, Math.PI / 2 - 0.08],
  ["west", -18.5, -1, 5.4, 4.4, Math.PI / 2 + 0.15],
  ["northwest", -19, 16.5, 6, 4.6, Math.PI / 2 + 0.55],
  ["penn", 14.5, -7, 6, 4.8, -Math.PI / 2 - 0.12],
  ["east", 20.5, 7.5, 5.2, 4.4, -Math.PI / 2 + 0.3],
  ["northeast", 12, 19.5, 5.6, 4.4, Math.PI + 0.2],
  ["north", -8.5, 23, 4.2, 3.8, Math.PI - 0.4],
] as const;

const authoredBases: readonly AuthoredBase[] = [
  ...([-1, 1] as const).map((side): AuthoredBase => ({
    ...BONE_GATE_WALL, id: side < 0 ? "gate:bone:west-wall" : "gate:bone:east-wall", zone: "waste",
    x: BONE_GATE.x + side * BONE_GATE_WALL.x, z: BONE_GATE.z + BONE_GATE_WALL.z,
    low: 0, high: BONE_GATE_WALL.height, datum: (ground) => ground(BONE_GATE.x, BONE_GATE.z),
  })),
  { ...CITADEL_MESA_BASE, id: "structure:citadel:mesa-base", zone: "waste", low: 0, high: CITADEL_MESA_BASE.height,
    datum: (ground) => ground(CITADEL_MESA_BASE.x, CITADEL_MESA_BASE.groundZ) },
  ...hearthfenHouses.map(([id, x, z, w, d, yaw]): AuthoredBase => ({
    id: `foundation:hearthfen:${id}`, zone: "over", x, z, width: w + 0.42, depth: d + 0.42, yaw,
    low: -0.35, high: 0.55, datum: (ground) => houseDatum(ground, x, z, w, d, yaw),
  })),
  { id: "foundation:cookie:gatehouse", zone: "over", x: CASTLE_DOOR.x, z: CASTLE_DOOR.z + 3.2,
    width: 16, depth: 4, low: 0, high: 9, datum: () => 7 - 0.3 },
  { id: "bridge:hearthfen:footbridge", zone: "over", x: footbridge[0], z: footbridge[1], width: 2.4, depth: 9.2,
    low: 0, high: 0.06, datum: footbridgeY },
  { id: "bridge:kingsbridge:deck", zone: "over", x: RIVER_X, z: 0, width: 25, depth: 4.8,
    low: 0, high: 0, datum: bridgeDeckY },
  ...[-9, -3, 3, 9].map((x): AuthoredBase => ({
    id: "bridge:kingsbridge:piers", zone: "over", x: RIVER_X + x, z: 0, width: 2.2, depth: 3.4,
    low: -9.3, high: -0.3, datum: bridgeDeckY,
  })),
];

function hitsAuthoredBase(base: AuthoredBase, rect: Footprint, edit: ProtectedEditVolume, ground: Ground) {
  const { x, z, width, depth, yaw = 0, datum, low, high } = base;
  const c = Math.cos(yaw), s = Math.sin(yaw), hw = width / 2, hd = depth / 2;
  const hx = Math.abs(c) * hw + Math.abs(s) * hd, hz = Math.abs(s) * hw + Math.abs(c) * hd;
  const overlap = intersection(rect, { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });
  if (!overlap) return false;
  const dx = (overlap.minX + overlap.maxX) / 2 - x, dz = (overlap.minZ + overlap.maxZ) / 2 - z;
  const rx = (overlap.maxX - overlap.minX) / 2, rz = (overlap.maxZ - overlap.minZ) / 2;
  if (Math.abs(c * dx - s * dz) > hw + Math.abs(c) * rx + Math.abs(s) * rz ||
      Math.abs(s * dx + c * dz) > hd + Math.abs(s) * rx + Math.abs(c) * rz) return false;
  const y = datum(ground);
  const support = ground((overlap.minX + overlap.maxX) / 2, (overlap.minZ + overlap.maxZ) / 2);
  return edit.max[1] >= Math.min(y + low, support) && edit.min[1] <= y + high;
}

const profile: Record<ProtectedAnchor["kind"], readonly [below: number, above: number]> = {
  "boss-arena": [4, 4],
  settlement: [3, 3],
  castle: [4, 4],
  spawn: [2, 2],
  "portal-arrival": [2, 2],
  "quest-site": [2, 2],
  "portal-entrance": [3, 3],
  "gate-footing": [4, 15],
  route: [2, 2],
};

function intersection(a: Footprint, b: Footprint): Footprint | null {
  const minX = Math.max(a.minX, b.minX), maxX = Math.min(a.maxX, b.maxX);
  const minZ = Math.max(a.minZ, b.minZ), maxZ = Math.min(a.maxZ, b.maxZ);
  return minX <= maxX && minZ <= maxZ ? { minX, minZ, maxX, maxZ } : null;
}

function distanceToRect([x, z]: Point, r: Footprint) {
  return Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));
}

function segmentHitsRect(a: Point, b: Point, r: Footprint) {
  let lo = 0, hi = 1;
  for (const [start, end, min, max] of [[a[0], b[0], r.minX, r.maxX], [a[1], b[1], r.minZ, r.maxZ]]) {
    const delta = end - start;
    if (delta === 0) {
      if (start < min || start > max) return false;
      continue;
    }
    const t0 = (min - start) / delta, t1 = (max - start) / delta;
    lo = Math.max(lo, Math.min(t0, t1));
    hi = Math.min(hi, Math.max(t0, t1));
    if (lo > hi) return false;
  }
  return true;
}

function capsuleHitsRect(a: Point, b: Point, radius: number, r: Footprint) {
  if (distanceToRect(a, r) <= radius || distanceToRect(b, r) <= radius || segmentHitsRect(a, b, r)) return true;
  const segment = [a, b];
  return [r.minX, r.maxX].some((x) => [r.minZ, r.maxZ].some((z) => distToPolyline(x, z, segment) <= radius));
}

function hitsHeight(rect: Footprint, edit: ProtectedEditVolume, ground: Ground, [below, above]: readonly [number, number]) {
  const { minX, maxX, minZ, maxZ } = rect;
  // Sample the clipped footprint against the unedited terrain; do not use a moving edit surface as the datum.
  const heights = [ground(minX, minZ), ground(minX, maxZ), ground(maxX, minZ), ground(maxX, maxZ),
    ground((minX + maxX) / 2, (minZ + maxZ) / 2)];
  return edit.min[1] <= Math.max(...heights) + above && edit.max[1] >= Math.min(...heights) - below;
}

function roadOverlap(a: Point, b: Point, width: number, rect: Footprint, axisWidth = false) {
  const bounds = {
    minX: Math.min(a[0], b[0]) - width, maxX: Math.max(a[0], b[0]) + width,
    minZ: Math.min(a[1], b[1]), maxZ: Math.max(a[1], b[1]),
  };
  if (axisWidth) {
    const overlap = intersection(rect, bounds);
    if (!overlap) return null;
    const xAt = (z: number) => a[0] + (b[0] - a[0]) * ((z - a[1]) / (b[1] - a[1]));
    const xa = xAt(overlap.minZ), xb = xAt(overlap.maxZ);
    return intersection(overlap, { ...overlap, minX: Math.min(xa, xb) - width, maxX: Math.max(xa, xb) + width });
  }
  const overlap = intersection(rect, { ...bounds, minZ: bounds.minZ - width, maxZ: bounds.maxZ + width });
  return overlap !== null && capsuleHitsRect(a, b, width, overlap) ? overlap : null;
}

function hitsRoad(path: readonly Point[], width: number, rect: Footprint, edit: ProtectedEditVolume, ground: Ground,
  vertical: readonly [number, number], axisWidth = false) {
  for (let i = 1; i < path.length; i++) {
    const overlap = roadOverlap(path[i - 1], path[i], width, rect, axisWidth);
    if (overlap && hitsHeight(overlap, edit, ground, vertical)) return true;
  }
  return false;
}

function hitsSurfaceRoad(road: SurfaceRoad, rect: Footprint, edit: ProtectedEditVolume, ground: Ground) {
  return road.paths.some((path) => hitsRoad(path, road.halfWidth, rect, edit, ground, [0, 0], road.axisWidth));
}

function hitsAnchor(anchor: ProtectedAnchor, rect: Footprint, edit: ProtectedEditVolume, ground: Ground) {
  const band = profile[anchor.kind];
  if (anchor.kind === "route") {
    const { halfWidth, points } = anchor;
    // The Overworld terrain's grading dies out at path distance 7, with side paths offset by 0.6.
    return hitsRoad(points, halfWidth, rect, edit, ground, band) ||
      (anchor.zone === "over" && hitsRoad(points, 7 - (halfWidth === 2.8 ? 0.6 : 0), rect, edit, ground, [0, 0]));
  }
  const { x, z } = anchor;
  const radius = "radius" in anchor ? anchor.radius : anchor.kind === "castle" ? 4 : 2;
  const dx = anchor.kind === "gate-footing" ? anchor.halfX : radius;
  const dz = anchor.kind === "gate-footing" ? anchor.halfZ : radius;
  const overlap = intersection(rect, { minX: x - dx, maxX: x + dx, minZ: z - dz, maxZ: z + dz });
  return overlap !== null && (anchor.kind === "gate-footing" || distanceToRect([x, z], overlap) <= radius) &&
    hitsHeight(overlap, edit, ground, band);
}

/** Zone-local XZ and world Y, against an unedited zone-local ground sampler. */
export function protectedVolumeIds(zone: ZoneId, edit: ProtectedEditVolume, ground: Ground): string[] {
  const [minX, , minZ] = edit.min;
  const [maxX, , maxZ] = edit.max;
  const rect = { minX, minZ, maxX, maxZ };
  return [...new Set([
    ...PROTECTED_ANCHORS.filter((anchor) => anchor.zone === zone && hitsAnchor(anchor, rect, edit, ground)).map(({ id }) => id),
    ...authoredBases.filter((base) => base.zone === zone && hitsAuthoredBase(base, rect, edit, ground)).map(({ id }) => id),
    ...SURFACE_ROADS.filter((road) => road.zone === zone && hitsSurfaceRoad(road, rect, edit, ground)).map(({ id }) => id),
  ])];
}

/** Adapter for an excavation caller using world-space volume bounds. */
export function makeProtectedVolumeCheck(zone: ZoneId, worldXOffset: number, ground: Ground): (edit: ProtectedEditVolume) => boolean {
  return ({ min, max }) => protectedVolumeIds(zone, {
    min: [min[0] - worldXOffset, min[1], min[2]], max: [max[0] - worldXOffset, max[1], max[2]],
  }, ground).length !== 0;
}
