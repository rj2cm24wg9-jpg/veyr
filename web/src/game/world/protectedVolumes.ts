import type { ZoneId } from "../data/zones.ts";
import { distToPolyline } from "../engine/noise.ts";
import { BONE_GATE, BONE_GATE_WALL, CITADEL_MESA_BASE } from "./layout.ts";
import { PROTECTED_ANCHORS, type ProtectedAnchor } from "./protectedAnchors.ts";

export const PROTECTION_MASK_VERSION = 2;

type Vec = [number, number, number];
export type ProtectedEditVolume = { min: Vec; max: Vec };
type Ground = (x: number, z: number) => number;
type Point = readonly [number, number];
type Footprint = { minX: number; minZ: number; maxX: number; maxZ: number };
type AuthoredBase = { id: string; zone: ZoneId; x: number; z: number; width: number; height: number; depth: number; datum: Point };

const authoredBases: readonly AuthoredBase[] = [
  ...([-1, 1] as const).map((side): AuthoredBase => ({
    ...BONE_GATE_WALL, id: side < 0 ? "gate:bone:west-wall" : "gate:bone:east-wall", zone: "waste",
    x: BONE_GATE.x + side * BONE_GATE_WALL.x, z: BONE_GATE.z + BONE_GATE_WALL.z,
    datum: [BONE_GATE.x, BONE_GATE.z],
  })),
  { ...CITADEL_MESA_BASE, id: "structure:citadel:mesa-base", zone: "waste", datum: [CITADEL_MESA_BASE.x, CITADEL_MESA_BASE.groundZ] },
];

function hitsAuthoredBase(base: AuthoredBase, rect: Footprint, edit: ProtectedEditVolume, ground: Ground) {
  const { x, z, width, depth, height, datum } = base;
  const overlap = intersection(rect, { minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 });
  if (!overlap) return false;
  const y = ground(...datum);
  const support = ground((overlap.minX + overlap.maxX) / 2, (overlap.minZ + overlap.maxZ) / 2);
  return edit.max[1] >= Math.min(y, support) && edit.min[1] <= y + height;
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

function hitsAnchor(anchor: ProtectedAnchor, rect: Footprint, edit: ProtectedEditVolume, ground: Ground) {
  const band = profile[anchor.kind];
  if (anchor.kind === "route") {
    const { halfWidth, points } = anchor;
    return points.slice(1).some((b, index) => {
      const a = points[index];
      const overlap = intersection(rect, {
        minX: Math.min(a[0], b[0]) - halfWidth, maxX: Math.max(a[0], b[0]) + halfWidth,
        minZ: Math.min(a[1], b[1]) - halfWidth, maxZ: Math.max(a[1], b[1]) + halfWidth,
      });
      return overlap !== null && capsuleHitsRect(a, b, halfWidth, overlap) && hitsHeight(overlap, edit, ground, band);
    });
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
  return [
    ...PROTECTED_ANCHORS.filter((anchor) => anchor.zone === zone && hitsAnchor(anchor, rect, edit, ground)).map(({ id }) => id),
    ...authoredBases.filter((base) => base.zone === zone && hitsAuthoredBase(base, rect, edit, ground)).map(({ id }) => id),
  ];
}

/** Adapter for an excavation caller using world-space volume bounds. */
export function makeProtectedVolumeCheck(zone: ZoneId, worldXOffset: number, ground: Ground): (edit: ProtectedEditVolume) => boolean {
  return ({ min, max }) => protectedVolumeIds(zone, {
    min: [min[0] - worldXOffset, min[1], min[2]], max: [max[0] - worldXOffset, max[1], max[2]],
  }, ground).length !== 0;
}
