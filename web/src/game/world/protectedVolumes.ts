import type { ZoneId } from "../data/zones.ts";
import { distToPolyline, fbm, rng } from "../engine/noise.ts";
import { BONE_GATE, BONE_GATE_WALL, CASTLE_DOOR, CITADEL_MESA_BASE, CREEK, DUN, HILL, PATH_MAIN, RIVER_X, VILLAGE } from "./layout.ts";
import { PROTECTED_ANCHORS, type ProtectedAnchor } from "./protectedAnchors.ts";
import { SURFACE_ROADS, type SurfaceRoad } from "./protectedRoads.ts";

export const PROTECTION_MASK_VERSION = 6;

type Vec = [number, number, number];
export type ProtectedEditVolume = { min: Vec; max: Vec };
type Ground = (x: number, z: number) => number;
type Point = readonly [number, number];
type Footprint = { minX: number; minZ: number; maxX: number; maxZ: number };
type AuthoredBase = {
  id: string; zone: ZoneId; x: number; z: number; width: number; depth: number; yaw?: number;
  low: number; high: number; datum: (ground: Ground) => number; meshOnly?: true;
};
type AuthoredRound = Pick<AuthoredBase, "id" | "zone" | "x" | "z" | "low" | "high" | "datum"> & {
  bottomRadius: number; topRadius: number;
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

const kingdomCottages = [
  ...([
    [165, 5.4, 5], [155, 5.4, 5], [122, 5.6, 5], [110, 5.4, 5], [25, 5.6, 5], [0, 6, 5],
    [-12, 5.4, 5], [-24, 5.4, 5], [-105, 5.6, 5], [-118, 5.4, 5], [-131, 5.4, 5], [-160, 5.6, 5], [135, 4.8, 4.6],
  ] as const).map(([deg, w, d]) => {
    const a = deg * Math.PI / 180, r = 42.2 - d / 2;
    return [`harrenvale:ring:${deg}`, Math.cos(a) * r, Math.sin(a) * r, w, d, Math.atan2(-Math.cos(a), -Math.sin(a))] as const;
  }),
  ["harrenvale:kit", -31, 7.6, 5.5, 4.5, Math.PI], ["harrenvale:wenna", -9.5, 18.5, 5, 6, Math.PI / 2],
  ["harrenvale:43", 9.5, 18.5, 5, 6, -Math.PI / 2], ["harrenvale:hob", 25, 5, 6, 5, -Math.PI / 2],
  ["harrenvale:45", 25, -6, 6, 5, -Math.PI / 2], ["harrenvale:46", -30, -8.4, 6, 5, 0],
  ["harrenvale:47", -9.5, -20, 5, 6, Math.PI / 2], ["harrenvale:48", -9.5, -30, 5, 6, Math.PI / 2],
  ["harrenvale:nell", -20, -26, 5, 5, 0], ["harrenvale:50", -12.5, -13.5, 4.5, 4.5, Math.atan2(12.5, 13.5)],
  ["harrenvale:51", 14.5, 11.5, 5, 5, Math.atan2(-14.5, -11.5)],
  ["harrenvale:holt", -17.5 - 6.4 * Math.sin(1.0123), 16 - 6.4 * Math.cos(1.0123), 6, 5, 1.0123 + Math.PI / 2],
  ["harrenvale:brannoc", -27, -17, 8, 6, Math.PI / 2], ["harrenvale:ox", 24, 25, 11, 7.5, Math.PI],
  ["harrenvale:hall", 10.5, 32.5, 11, 11, -Math.PI / 2], ["harrenvale:maree", 24, -26.5, 10, 6.5, 0],
  ["millcross:aldo", -86, -52, 5.4, 5, -Math.PI / 2], ["millcross:72", -110, -61, 5.6, 5, Math.PI / 2],
  ["millcross:73", -106.5, -71.5, 5, 4.6, Math.PI / 4], ["millcross:74", -114, -49, 6, 5, Math.PI / 2 + 0.4],
] as const;

const castleRooms = [
  ["entry", 7, -1, DUN.hallEnd], ["traps", 4, DUN.trapZ0 - 2, DUN.trapZ1 + 2],
  ["weights", 8, DUN.weightZ0, DUN.weightZ1], ["gallery", 7, DUN.doorZ, DUN.galleryZ1],
  ["passage", 2.4, DUN.galleryZ1, DUN.arena.z - DUN.arena.r + 1],
] as const;
const castleWalls = [
  [-7, -1, 7, -1, 3.2], [-7, -1, -7, DUN.hallEnd, 0], [7, -1, 7, DUN.hallEnd, 0],
  [-7, DUN.hallEnd, -4, DUN.hallEnd, 0], [4, DUN.hallEnd, 7, DUN.hallEnd, 0],
  [-4, DUN.hallEnd, -4, DUN.weightZ0, 0], [4, DUN.hallEnd, 4, DUN.weightZ0, 0],
  [-8, DUN.weightZ0, -4, DUN.weightZ0, 0], [4, DUN.weightZ0, 8, DUN.weightZ0, 0],
  [-8, DUN.weightZ0, -8, DUN.weightZ1, 0], [8, DUN.weightZ0, 8, DUN.weightZ1, 0],
  [-8, DUN.doorZ, 8, DUN.doorZ, 6], [-7, DUN.doorZ, -7, DUN.galleryZ1, 0],
  [7, DUN.doorZ, 7, DUN.galleryZ1, 0], [-7, DUN.galleryZ1, 7, DUN.galleryZ1, 4.4],
  [-2.4, DUN.galleryZ1, -2.4, DUN.arena.z - DUN.arena.r + 1, 0],
  [2.4, DUN.galleryZ1, 2.4, DUN.arena.z - DUN.arena.r + 1, 0],
] as const;

const gatehouseDatum = () => 7 - 0.3;
const hillDatum = (ground: Ground) => ground(HILL.x, HILL.z) - 0.5;
const lodgeDatum = () => (fbm(-30 * 0.012 + 31, -79.5 * 0.012 - 7, 4) - 0.5) * 14 * 0.7 + 0.2;
const drearDeckY = 0.62;
const drearHuts = [
  [-53, 64, 5.4, 5, Math.PI / 2], [-30, 57.5, 4, 3.6, -Math.PI / 2], [-55, 53, 4.4, 4, Math.PI / 2],
  [-24, 68, 4, 4, -Math.PI / 2], [-44, 80, 4.6, 4, Math.PI], [-27, 48, 4, 4, 0],
] as const;
const drearStilts = drearHuts.flatMap(([hx, hz, w, d, yaw], hut) => {
  const random = rng((hut + 1) * 71 + 3);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [-1, 0, 1].flatMap((sx) => [-1, 1].map((sz) => {
    const lx = sx * w / 2, lz = sz * d / 2 + (sz > 0 ? 0.6 : 0);
    const pitch = (random() - 0.5) * 0.08, roll = (random() - 0.5) * 0.08;
    const dx = -Math.sin(roll), dz = Math.sin(pitch) * Math.cos(roll);
    return { id: `foundation:drear:stilts:${hut + 1}`, hx, hz, x: hx + c * lx + s * lz, z: hz - s * lx + c * lz,
      axis: [c * dx + s * dz, Math.cos(pitch) * Math.cos(roll), -s * dx + c * dz] as const };
  }));
});

const harrenvaleFoots = (() => {
  const r = 44.6, half = 5.5 / r;
  return [[-Math.PI / 2 + half, Math.PI / 2 - half], [Math.PI / 2 + half, Math.PI - half],
    [-Math.PI + half, -Math.PI / 2 - half]].flatMap(([a0, a1], arc) => {
    const n = Math.ceil((a1 - a0) * r / 6.5);
    return Array.from({ length: n }, (_, i): AuthoredBase => {
      const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n;
      const mid = (a + b) / 2, radius = r * Math.cos((b - a) / 2);
      const x = Math.cos(mid) * radius, z = Math.sin(mid) * radius;
      const yaw = Math.atan2(-Math.cos(mid), -Math.sin(mid));
      return { id: `foundation:harrenvale:curtain:${arc}:${i}`, zone: "kingdom",
        x: x - 0.3 * Math.sin(yaw), z: z - 0.3 * Math.cos(yaw),
        width: 2 * r * Math.sin((b - a) / 2) + 0.5, depth: 3.3, yaw, low: 0, high: 1.6, meshOnly: true,
        datum: (ground) => Math.min(ground(Math.cos(a) * r, Math.sin(a) * r),
          ground(Math.cos(b) * r, Math.sin(b) * r), ground(x, z), ground(x * 1.03, z * 1.03)) - 1.4 };
    });
  });
})();

const nurseryGap = Math.asin(2.5 / DUN.arena.r);
const nurseryWalls = [
  [-Math.PI / 2 + nurseryGap, Math.PI / 2 - nurseryGap],
  [Math.PI / 2 + nurseryGap, 3 * Math.PI / 2 - nurseryGap],
].flatMap(([start, end]) => {
  const count = Math.ceil((end - start) / 0.3);
  return Array.from({ length: count }, (_, i): Omit<AuthoredBase, "id"> => {
    const a = start + (end - start) * i / count;
    const b = start + (end - start) * (i + 1) / count;
    const r = DUN.arena.r;
    return {
      zone: "castle", x: (Math.cos(a) + Math.cos(b)) * r / 2, z: DUN.arena.z + (Math.sin(a) + Math.sin(b)) * r / 2,
      width: 2 * r * Math.sin((b - a) / 2) + 0.3, depth: 1.2, yaw: Math.PI / 2 - (a + b) / 2,
      low: 0, high: 9, meshOnly: true, datum: () => 0,
    };
  });
});

const authoredRounds: readonly AuthoredRound[] = [
  ...Array.from({ length: 4 }, (_, i): AuthoredRound => {
    const a = i * Math.PI / 2 + Math.PI / 4;
    return { id: `foundation:cookie:hill-tower:${i}`, zone: "over", x: HILL.x + Math.cos(a) * 15, z: HILL.z + Math.sin(a) * 15,
      bottomRadius: 3.4, topRadius: 3, low: 0, high: 16, datum: hillDatum };
  }),
  { id: "foundation:cookie:hill-keep", zone: "over", x: HILL.x, z: HILL.z, low: 0, high: 30,
    bottomRadius: 5.4, topRadius: 4.6, datum: hillDatum },
  { id: "foundation:cookie:nursery-floor", zone: "castle", x: 0, z: DUN.arena.z, low: 0.01, high: 0.01,
    bottomRadius: DUN.arena.r + 1, topRadius: DUN.arena.r + 1, datum: () => 0 },
  { id: "foundation:millcross:windmill", zone: "kingdom", x: -101.5, z: -49.5, low: 0, high: 11,
    bottomRadius: 3.5, topRadius: 2.5, datum: (ground) => ground(-101.5, -49.5) - 0.6 },
];

const authoredBases: readonly AuthoredBase[] = [
  ...([-1, 1] as const).map((side): AuthoredBase => ({
    ...BONE_GATE_WALL, id: side < 0 ? "gate:bone:west-wall" : "gate:bone:east-wall", zone: "waste",
    x: BONE_GATE.x + side * BONE_GATE_WALL.x, z: BONE_GATE.z + BONE_GATE_WALL.z,
    low: 0, high: BONE_GATE_WALL.height, datum: (ground) => ground(BONE_GATE.x, BONE_GATE.z),
  })),
  ...[-6, 6].map((x): AuthoredBase => ({
    id: "gate:bone:post-base", zone: "waste", x: BONE_GATE.x + x, z: BONE_GATE.z,
    width: 3, depth: 3, low: 0, high: 12, meshOnly: true, datum: (ground) => ground(BONE_GATE.x, BONE_GATE.z),
  })),
  { id: "gate:bone:lintel", zone: "waste", x: BONE_GATE.x, z: BONE_GATE.z, width: 15, depth: 3,
    low: 10, high: 12.4, meshOnly: true, datum: (ground) => ground(BONE_GATE.x, BONE_GATE.z) },
  { ...CITADEL_MESA_BASE, id: "structure:citadel:mesa-base", zone: "waste", low: 0, high: CITADEL_MESA_BASE.height,
    datum: (ground) => ground(CITADEL_MESA_BASE.x, CITADEL_MESA_BASE.groundZ) },
  ...hearthfenHouses.map(([id, x, z, w, d, yaw]): AuthoredBase => ({
    id: `foundation:hearthfen:${id}`, zone: "over", x, z, width: w + 0.42, depth: d + 0.42, yaw,
    low: -0.35, high: 0.55, datum: (ground) => houseDatum(ground, x, z, w, d, yaw),
  })),
  { id: "foundation:cookie:gatehouse", zone: "over", x: CASTLE_DOOR.x, z: CASTLE_DOOR.z + 3.2,
    width: 16, depth: 4, low: 0, high: 9, datum: gatehouseDatum },
  ...[-1, 1].map((side): AuthoredBase => ({
    id: `foundation:cookie:gatehouse-tower:${side < 0 ? "west" : "east"}`, zone: "over",
    x: CASTLE_DOOR.x + side * 4.4, z: CASTLE_DOOR.z + 2.2, width: 3.6, depth: 4.4,
    low: 0, high: 12, meshOnly: true, datum: gatehouseDatum,
  })),
  ...Array.from({ length: 4 }, (_, i): AuthoredBase => ({
    id: `foundation:cookie:stair:${i}`, zone: "over", x: CASTLE_DOOR.x, z: CASTLE_DOOR.z - 0.8 - i,
    width: 5, depth: 1.2, low: -0.5 - i * 0.3, high: -0.2 - i * 0.3, meshOnly: true, datum: gatehouseDatum,
  })),
  ...kingdomCottages.map(([id, x, z, w, d, yaw]): AuthoredBase => ({
    id: `foundation:${id}`, zone: "kingdom", x, z, width: w + 0.4, depth: d + 0.4, yaw,
    low: -0.45, high: 0.55, meshOnly: true, datum: (ground) => houseDatum(ground, x, z, w, d, yaw),
  })),
  ...([["over", "hearthfen", 10.5, 7.5, -Math.PI / 2], ["kingdom", "harrenvale", -17.5, 16, 1.0123]] as const)
    .map(([zone, site, x, z, yaw]): AuthoredBase => ({
      id: `foundation:${site}:smithy`, zone, x, z, width: 7.4, depth: 5.4, yaw,
      low: -0.3, high: 0.3, meshOnly: true, datum: (ground) => houseDatum(ground, x, z, 7, 5, yaw),
    })),
  ...[Math.PI / 2, -Math.PI / 2, 0].flatMap((gap, i) => [-1, 1].map((side): AuthoredBase => {
    const a = gap + side * (2.8 + 0.3) / VILLAGE.r;
    const x = VILLAGE.x + Math.cos(a) * VILLAGE.r, z = VILLAGE.z + Math.sin(a) * VILLAGE.r;
    return { id: `foundation:hearthfen:palisade-gate:${i}`, zone: "over", x, z, width: 0.4, depth: 0.4, yaw: -a,
      low: -0.2, high: 4.8, meshOnly: true, datum: (ground) => ground(x, z) };
  })),
  ...harrenvaleFoots,
  { id: "foundation:royal-lodge:plinth", zone: "hunt", x: -30, z: -79.5, width: 20.6, depth: 17.6,
    low: -0.48, high: 0.02, meshOnly: true, datum: lodgeDatum },
  ...([
    [-7, -8.5, -1, -8.5], [2.6, -8.5, 10, -8.5], [10, -8.5, 10, -4.2], [10, 5.6, 10, 8.5],
    [-10, 8.5, -3, 8.5], [-3, 8.5, 4, 8.5], [4, 8.5, 10, 8.5], [-10, -6, -10, 8.5],
  ] as const).map(([ax, az, bx, bz], i): AuthoredBase => ({
    id: `foundation:royal-lodge:wall:${i}`, zone: "hunt", x: -30 + (ax + bx) / 2, z: -79.5 + (az + bz) / 2,
    width: Math.hypot(bx - ax, bz - az) + 0.3, depth: 1, yaw: Math.atan2(bx - ax, bz - az) - Math.PI / 2,
    low: 0, high: 0.9, meshOnly: true, datum: lodgeDatum,
  })),
  ...drearHuts.map(([x, z, w, d, yaw], i): AuthoredBase => ({
    id: `foundation:drear:deck:${i + 1}`, zone: "mire", x: x + Math.sin(yaw) * 0.6, z: z + Math.cos(yaw) * 0.6,
    width: w + 0.5, depth: d + 1.4, yaw, low: -0.16, high: 0, meshOnly: true, datum: () => drearDeckY,
  })),
  ...[-1, -0.5, 0, 0.5, 1].map((side): AuthoredBase => ({
    id: "foundation:drear:village-deck-stringers", zone: "mire", x: -40 - side * (8 - 0.15), z: 62,
    width: 0.16, depth: 22, low: -0.28, high: -0.08, meshOnly: true, datum: () => drearDeckY,
  })),
  { id: "foundation:sunken-chapel:nave", zone: "mire", x: 31, z: 2, width: 18, depth: 10,
    low: -0.29, high: 0.01, meshOnly: true, datum: () => -0.24 },
  { id: "foundation:last-rites-camp:censer-post", zone: "waste", x: -26, z: -96, width: 0.22, depth: 0.22,
    low: 0, high: 3.2, meshOnly: true, datum: (ground) => ground(-26, -96) },
  ...Array.from({ length: 12 }, (_, i): AuthoredBase => {
    const a = i / 12 * Math.PI * 2, r = 15;
    return { id: `foundation:cookie:hill-wall:${i}`, zone: "over", x: HILL.x + Math.cos(a) * r, z: HILL.z + Math.sin(a) * r,
      width: Math.PI * 2 * r / 12 + 0.4, depth: 2.2, yaw: -a + Math.PI / 2,
      low: 0, high: 8, meshOnly: true, datum: hillDatum };
  }),
  ...castleRooms.map(([id, halfWidth, z0, z1]): AuthoredBase => ({
    id: `foundation:cookie:interior:${id}`, zone: "castle", x: 0, z: (z0 + z1) / 2, width: halfWidth * 2,
    depth: z1 - z0, low: -0.4, high: 0, meshOnly: true, datum: () => 0,
  })),
  ...castleWalls.flatMap(([x0, z0, x1, z1, gap], i) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
    const parts = gap ? [[0, (len - gap) / 2], [(len + gap) / 2, len]] : [[0, len]];
    return parts.map(([a, b], j): AuthoredBase => {
      const t = (a + b) / (2 * len);
      return { id: `foundation:cookie:interior-wall:${i}:${j}`, zone: "castle", x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t,
        width: b - a, depth: 0.8, yaw, low: 0, high: 1.2, meshOnly: true, datum: () => 0 };
    });
  }),
  ...nurseryWalls.map((wall, i) => ({ ...wall, id: `foundation:cookie:nursery-wall:${i}` })),
  { id: "bridge:hearthfen:footbridge", zone: "over", x: footbridge[0], z: footbridge[1], width: 2.4, depth: 9.2,
    low: 0, high: 0.06, datum: footbridgeY },
  ...[-1, 1].map((side): AuthoredBase => ({
    id: "bridge:hearthfen:stringers", zone: "over", x: footbridge[0] + Math.cos(0.1) * side * 1.15,
    z: footbridge[1] - Math.sin(0.1) * side * 1.15, width: 0.18, depth: 9.4, yaw: 0.1,
    low: -0.24, high: -0.06, meshOnly: true, datum: footbridgeY,
  })),
  { id: "bridge:kingsbridge:deck", zone: "over", x: RIVER_X, z: 0, width: 25, depth: 4.8,
    low: 0, high: 0, datum: bridgeDeckY },
  ...([-1, 1] as const).map((side): AuthoredBase => ({
    id: side < 0 ? "bridge:kingsbridge:west-span" : "bridge:kingsbridge:east-span", zone: "over",
    x: RIVER_X + side * 8.1, z: 0, width: 7.8, depth: 5.2,
    low: -0.85, high: -0.05, meshOnly: true, datum: bridgeDeckY,
  })),
  ...[-9, -3, 3, 9].map((x): AuthoredBase => ({
    id: "bridge:kingsbridge:piers", zone: "over", x: RIVER_X + x, z: 0, width: 2.2, depth: 3.4,
    low: -9.3, high: -0.3, datum: bridgeDeckY,
  })),
];

function hitsAuthoredRound(shape: AuthoredRound, rect: Footprint, edit: ProtectedEditVolume, ground: Ground) {
  const y = shape.datum(ground);
  const bottom = y + shape.low, top = y + shape.high;
  if (edit.max[1] < bottom || edit.min[1] > top) return false;
  const t = top === bottom ? 0 : (Math.max(bottom, edit.min[1]) - bottom) / (top - bottom);
  const radius = shape.bottomRadius + (shape.topRadius - shape.bottomRadius) * t;
  return distanceToRect([shape.x, shape.z], rect) <= radius;
}

function hitsDrearStilt(post: (typeof drearStilts)[number], rect: Footprint, edit: ProtectedEditVolume, ground: Ground) {
  const bottom = Math.min(ground(post.hx, post.hz) - 0.4, drearDeckY - 0.6);
  const half = (drearDeckY - bottom + 0.1) / 2;
  const interval = (center: number, axis: number) => {
    const radial = Math.sqrt(Math.max(0, 1 - axis * axis));
    const ends = [center - half * axis, center + half * axis];
    return [Math.min(ends[0] - 0.15 * radial, ends[1] - 0.12 * radial),
      Math.max(ends[0] + 0.15 * radial, ends[1] + 0.12 * radial)] as const;
  };
  const [minX, maxX] = interval(post.x, post.axis[0]);
  const [minZ, maxZ] = interval(post.z, post.axis[2]);
  const [minY, maxY] = interval((bottom + drearDeckY) / 2, post.axis[1]);
  return edit.max[1] >= minY && edit.min[1] <= maxY && intersection(rect, { minX, maxX, minZ, maxZ }) !== null;
}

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
  const support = base.meshOnly ? y + low : ground((overlap.minX + overlap.maxX) / 2, (overlap.minZ + overlap.maxZ) / 2);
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
    ...authoredRounds.filter((shape) => shape.zone === zone && hitsAuthoredRound(shape, rect, edit, ground)).map(({ id }) => id),
    ...(zone === "mire" ? drearStilts.filter((post) => hitsDrearStilt(post, rect, edit, ground)).map(({ id }) => id) : []),
    ...SURFACE_ROADS.filter((road) => road.zone === zone && hitsSurfaceRoad(road, rect, edit, ground)).map(({ id }) => id),
  ])];
}

/** Adapter for an excavation caller using world-space volume bounds. */
export function makeProtectedVolumeCheck(zone: ZoneId, worldXOffset: number, ground: Ground): (edit: ProtectedEditVolume) => boolean {
  return ({ min, max }) => protectedVolumeIds(zone, {
    min: [min[0] - worldXOffset, min[1], min[2]], max: [max[0] - worldXOffset, max[1], max[2]],
  }, ground).length !== 0;
}
