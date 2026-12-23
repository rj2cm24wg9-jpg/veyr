import { BoxGeometry, BufferAttribute, Color, ConeGeometry, CylinderGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BASE_STATIONS, type BaseStation } from "../data/base-stations.ts";

/** Playable overworld bounds. Mirrors BOUNDS in world/layout.ts; kept here rather than imported because layout.ts pulls in engine/noise through an extensionless import, which node --test cannot resolve — and this module must stay unit-testable. */
export const WORLD_BOUNDS = { minX: -112, maxX: 236, minZ: -72, maxZ: 212 } as const;

/**
 * Legacy homestead plot (south-east of Hearthfen). The build grid is no longer
 * anchored here — pieces are world-anchored (see snapPiece/piecePoint) and can
 * be placed anywhere in the overworld within reach. PLOT survives for two
 * reasons only: migrating old plot-relative saves in readHomestead, and the
 * terrain flattening in engine/terrain.ts that keeps the old plot level.
 */
export const PLOT = { x: 6, z: -53, cells: 10, step: 2, height: 2.4, reach: 7 } as const;
export const BUILD_LIMIT = 240;
export type PieceKind = string;
export type PieceInteraction = { piece: Piece; say: (text: string) => void; openChest: () => void; rest: () => void; warmUp: () => void; openCraft: () => void; steady?: () => void; light?: () => void; swing?: () => void; pull?: () => void };
export type PieceDef = {
  name: string;
  cost: readonly (readonly [id: string, n: number])[];
  footprint: "edge" | "floor" | "roof" | "prop";
  geometry?: () => BufferGeometry;
  collision?: readonly (readonly [offsetX: number, offsetZ: number, width: number, depth: number])[];
  /** a full-height wall: holds up a roof and blocks to the eaves */
  wall?: boolean;
  /** opens and shuts: `collision` is what stands in the way while it is shut */
  gate?: boolean;
  /** slots of storage (a chest, barrel or strongbox) */
  storage?: number;
  interaction?: { label: string; run: (context: PieceInteraction) => void };
};
export const BUILD: Record<string, PieceDef> = Object.assign(Object.create(null), {
  floor: { name: "Floor", footprint: "floor", cost: [["mat_wood", 2]] },
  wall: { name: "Wall", footprint: "edge", cost: [["mat_wood", 4]], collision: [[0, 0, 2, 0.17]], wall: true },
  doorway: { name: "Doorway", footprint: "edge", cost: [["mat_wood", 3], ["mat_stone", 2]], collision: [[-0.79, 0, 0.42, 0.2], [0.79, 0, 0.42, 0.2]], wall: true },
  roof: { name: "Flat roof", footprint: "roof", cost: [["mat_wood", 4]] },
  stairs: { name: "Stairs", footprint: "prop", cost: [["mat_wood", 4], ["mat_stone", 2]] },
  fence: { name: "Fence", footprint: "edge", cost: [["mat_wood", 2]], collision: [[0, 0, 2, 0.14]] },
  chest: { name: "Chest", footprint: "prop", cost: [["mat_wood", 4], ["mat_iron", 1]], collision: [[0, 0, 1.1, 0.65]], storage: 16, interaction: { label: "Open storage chest", run: (c: PieceInteraction) => c.openChest() } },
  campfire: { name: BASE_STATIONS.base_campfire.name, footprint: "prop", cost: BASE_STATIONS.base_campfire.cost, collision: [[0, 0, 0.75, 0.75]], interaction: { label: "Warm up and cook at the campfire", run: (c: PieceInteraction) => { c.warmUp(); c.openCraft(); } } },
  bed: { name: "Bedroll", footprint: "prop", cost: [["mat_wood", 2], ["mat_fibre", 2]], interaction: { label: "Set home respawn at this bedroll", run: (c: PieceInteraction) => c.rest() } },
  bench: { name: BASE_STATIONS.base_workbench.name, footprint: "prop", cost: BASE_STATIONS.base_workbench.cost, collision: [[0, 0, 1.48, 0.62]], interaction: { label: "Craft at your bench", run: (c: PieceInteraction) => c.openCraft() } },
});

export function registerPiece(kind: PieceKind, def: PieceDef & { geometry: () => BufferGeometry }) {
  if (BUILD[kind]) throw new Error("Duplicate homestead piece: " + kind);
  BUILD[kind] = def;
}

const box = (w: number, h: number, d: number, x: number, y: number, z = 0) => new BoxGeometry(w, h, d).translate(x, y, z);
/** Stations drawn here; the workbench and campfire are first-homestead pieces with their own look. */
const geometry: Record<Exclude<BaseStation, "base_workbench" | "base_campfire">, () => BufferGeometry[]> = {
  base_forge: () => [box(1.35, 0.3, 1.15, 0, 0.15), box(1.15, 0.4, 0.95, 0, 0.49), box(0.58, 0.65, 0.48, 0, 0.92, -0.22)],
  base_anvil: () => [box(0.7, 0.54, 0.56, 0, 0.27), box(0.46, 0.2, 0.38, 0, 0.64), box(1.2, 0.16, 0.49, 0, 0.78)],
  base_alchemy: () => [box(1.34, 0.12, 0.7, 0, 0.78), box(0.17, 0.72, 0.59, -0.52, 0.36), box(0.17, 0.72, 0.59, 0.52, 0.36), new CylinderGeometry(0.18, 0.26, 0.32, 10).translate(0.25, 1, 0)],
  base_furnace: () => [box(1.3, 1.1, 1.1, 0, 0.55), box(1.4, 0.16, 1.2, 0, 1.18), box(0.5, 0.42, 0.06, 0, 0.42, 0.56), box(0.36, 0.9, 0.36, 0.3, 1.6, -0.25)],
  base_sawmill: () => [box(1.6, 0.12, 0.7, 0, 0.82), box(0.14, 0.8, 0.6, -0.68, 0.4), box(0.14, 0.8, 0.6, 0.68, 0.4), new CylinderGeometry(0.34, 0.34, 0.04, 16).rotateX(Math.PI / 2).translate(0.1, 0.98, 0), box(0.9, 0.2, 0.24, -0.3, 0.98, 0.12)],
  base_jeweller: () => [box(1.2, 0.1, 0.62, 0, 0.86), box(1.1, 0.8, 0.54, 0, 0.4), new CylinderGeometry(0.03, 0.03, 0.4, 6).translate(0.4, 1.11, -0.15), new CylinderGeometry(0.12, 0.08, 0.1, 8).translate(0.4, 1.3, -0.15), box(0.2, 0.08, 0.2, -0.3, 0.95, 0)],
  base_rack: () => [box(0.12, 1.45, 0.58, -0.54, 0.72), box(0.12, 1.45, 0.58, 0.54, 0.72), box(1.2, 0.12, 0.12, 0, 1.36), box(0.8, 0.75, 0.12, 0, 0.92)],
};

/** Each station's colours, one per part in order (the last repeats). */
const STATION_PAINT: Record<keyof typeof geometry, number[]> = {
  base_forge: [0x6d6b60, 0x8f8e7d, 0x3b3b3b],
  base_anvil: [0x805033, 0x454d50, 0x5a6266],
  base_alchemy: [0xc89152, 0x805033, 0x805033, 0x6aa38a],
  base_furnace: [0x8f8e7d, 0x6d6b60, 0xff8c3a, 0x5d5a52],
  base_sawmill: [0xc89152, 0x805033, 0x805033, 0xb8c0c4, 0xa87a48],
  base_jeweller: [0x6b3f5a, 0x805033, 0xd4a755, 0xd4a755, 0x9b6fd0],
  base_rack: [0x805033, 0x805033, 0x805033, 0xb7a784],
};
function painted(parts: BufferGeometry[], hexes: number[]) {
  const c = new Color();
  return parts.map((g, i) => {
    const geo = g;
    c.setHex(hexes[Math.min(i, hexes.length - 1)]);
    const n = geo.getAttribute("position").count;
    const rgb = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) c.toArray(rgb, k * 3);
    geo.setAttribute("color", new BufferAttribute(rgb, 3));
    return geo;
  });
}

for (const id of Object.keys(geometry) as (keyof typeof geometry)[]) {
  const { kind, name, cost } = BASE_STATIONS[id];
  registerPiece(kind, {
    name, cost, footprint: "prop", collision: [[0, 0, 1.35, 0.85]],
    interaction: { label: "Craft at " + name, run: (c) => c.openCraft() },
    geometry: () => {
      const parts = painted(geometry[id](), STATION_PAINT[id]);
      const merged = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      return merged;
    },
  });
}

/** Pieces beyond the first homestead: stone, glass, storage, furniture and light. Each kind draws as one instanced batch. */
const look = (parts: [BufferGeometry, number][]) => () => {
  const geos = parts.map(([g, hex]) => {
    const c = new Color(hex);
    const n = g.getAttribute("position").count;
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute("color", new BufferAttribute(rgb, 3));
    return g;
  });
  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  return merged;
};
const grey = 0x8f8e7d, dark = 0x6d6b60, oak = 0xc89152, timber = 0x805033, ironC = 0x454d50, glassC = 0x9fc6d4, flame = 0xffb347;
const brickWall = (gap: boolean) => {
  const parts: [BufferGeometry, number][] = [];
  for (let row = 0; row < 8; row++) {
    const y = 0.15 + row * 0.3;
    const off = row % 2 ? 0.25 : 0;
    for (let k = -2; k <= 2; k++) {
      const x = k * 0.5 + off;
      if (Math.abs(x) > 1.0) continue;
      if (gap && row >= 3 && row <= 5 && Math.abs(x) < 0.55) continue;
      parts.push([box(0.48, 0.28, 0.26, x, y), (row + k) % 3 ? grey : dark]);
    }
  }
  if (gap) {
    parts.push([box(1.0, 0.9, 0.04, 0, 1.2), glassC], [box(1.1, 0.08, 0.3, 0, 0.75), timber], [box(1.1, 0.08, 0.3, 0, 1.65), timber], [box(0.06, 0.9, 0.08, 0, 1.2), timber]);
  }
  return parts;
};
/** `hinge` is how far each leaf hangs from the middle. */
export const GATE = { hinge: 0.84 } as const;
/** A gate's parts: a leaf hangs from its own origin along +x, the posts stand either side of the opening. */
export function gateGeometry(part: "posts" | "leaf" | "whole"): BufferGeometry {
  const posts: [BufferGeometry, number][] = [];
  if (part !== "leaf") {
    for (const x of [-0.93, 0.93]) posts.push([new CylinderGeometry(0.1, 0.12, 3.1, 7).translate(x, 1.55, 0), timber], [new ConeGeometry(0.11, 0.26, 7).translate(x, 3.22, 0), oak]);
    posts.push([new CylinderGeometry(0.09, 0.09, 2.2, 7).rotateZ(Math.PI / 2).translate(0, 2.86, 0), timber]);
  }
  const leaf = (): [BufferGeometry, number][] => [
    ...[0.115, 0.32, 0.525, 0.73].flatMap((x, i) => [[new CylinderGeometry(0.085, 0.095, 2.1 + (i % 2) * 0.12, 6).translate(x, 1.13 + (i % 2) * 0.06, 0), i % 2 ? 0x8d5b3a : timber],
      [new ConeGeometry(0.085, 0.2, 6).translate(x, 2.28 + (i % 2) * 0.12, 0), oak]] as [BufferGeometry, number][]),
    [box(0.82, 0.13, 0.25, 0.41, 0.55), 0x6a4128], [box(0.82, 0.13, 0.25, 0.41, 1.75), 0x6a4128], [box(1.32, 0.1, 0.23, 0, 0).rotateZ(1.0).translate(0.41, 1.15, 0), 0x6a4128],
    [box(0.34, 0.07, 0.27, 0.17, 0.55), ironC], [box(0.34, 0.07, 0.27, 0.17, 1.75), ironC],
  ];
  if (part === "posts") return look(posts)();
  if (part === "leaf") return look(leaf())();
  const at = (g: BufferGeometry, side: number) => (side > 0 ? g.rotateY(Math.PI) : g).translate(GATE.hinge * side, 0, 0);
  return look([...posts, ...[-1, 1].flatMap((side) => leaf().map(([g, c]) => [at(g, side), c] as [BufferGeometry, number]))])();
}
const STONE_PIECES: Record<string, PieceDef & { geometry: () => BufferGeometry }> = {
  stone_floor: { name: "Flagstone floor", footprint: "floor", cost: [["mat_brick", 3]], geometry: look([[box(1.98, 0.17, 1.98, 0, 0.0), dark],
    ...[-0.5, 0.5].flatMap((x) => [-0.5, 0.5].map((z) => [box(0.94, 0.1, 0.94, x, 0.12, z), (x + z) ? grey : 0xa3a190] as [BufferGeometry, number]))]) },
  stone_wall: { name: "Stone wall", footprint: "edge", cost: [["mat_brick", 6]], collision: [[0, 0, 2, 0.28]], wall: true, geometry: look(brickWall(false)) },
  window: { name: "Window wall", footprint: "edge", cost: [["mat_brick", 4], ["mat_glass", 2]], collision: [[0, 0, 2, 0.28]], wall: true, geometry: look(brickWall(true)) },
  palisade: { name: "Palisade", footprint: "edge", cost: [["mat_wood", 6]], collision: [[0, 0, 2, 0.3]],
    geometry: look([-0.8, -0.4, 0, 0.4, 0.8].flatMap((x, i) => [[new CylinderGeometry(0.17, 0.19, 2.6 + (i % 2) * 0.3, 7).translate(x, 1.3 + (i % 2) * 0.15, 0), timber], [new ConeGeometry(0.17, 0.35, 7).translate(x, 2.77 + (i % 2) * 0.3, 0), oak]] as [BufferGeometry, number][])) },
  /** Two leaves of the palisade's own logs under a beam. They open and shut (world/gate-view.ts); raiders force it rather than break it (systems/raid.ts). */
  gate: { name: "Gate", footprint: "edge", cost: [["mat_wood", 8], ["mat_iron", 1]], collision: [[0, 0, 2, 0.3]], gate: true,
    interaction: { label: "Open the gate", run: (c: PieceInteraction) => c.swing?.() }, geometry: () => gateGeometry("whole") },
  barrel: { name: "Barrel", footprint: "prop", cost: [["mat_plank", 4], ["mat_copper", 1]], storage: 12, collision: [[0, 0, 0.8, 0.8]],
    interaction: { label: "Open barrel", run: (c: PieceInteraction) => c.openChest() },
    geometry: look([[new CylinderGeometry(0.36, 0.36, 0.95, 12).translate(0, 0.48, 0), oak], [new CylinderGeometry(0.4, 0.4, 0.07, 12).translate(0, 0.2, 0), ironC], [new CylinderGeometry(0.4, 0.4, 0.07, 12).translate(0, 0.78, 0), ironC], [new CylinderGeometry(0.33, 0.33, 0.04, 12).translate(0, 0.96, 0), timber]]) },
  strongbox: { name: "Strongbox", footprint: "prop", cost: [["mat_plank", 6], ["mat_steel", 2], ["mat_bronze_bar", 2]], storage: 32, collision: [[0, 0, 1.5, 0.85]],
    interaction: { label: "Open strongbox", run: (c: PieceInteraction) => c.openChest() },
    geometry: look([[box(1.45, 0.75, 0.82, 0, 0.42), timber], [box(1.5, 0.18, 0.88, 0, 0.88), ironC], ...[-0.55, 0, 0.55].map((x) => [box(0.1, 0.96, 0.86, x, 0.48), ironC] as [BufferGeometry, number]), [box(0.2, 0.22, 0.06, 0, 0.66, 0.44), 0xd4a755]]) },
  table: { name: "Table", footprint: "prop", cost: [["mat_plank", 4]], collision: [[0, 0, 1.5, 0.9]],
    geometry: look([[box(1.5, 0.1, 0.9, 0, 0.82), oak], ...[[-0.65, -0.35], [0.65, -0.35], [-0.65, 0.35], [0.65, 0.35]].map(([x, z]) => [box(0.1, 0.8, 0.1, x, 0.4, z), timber] as [BufferGeometry, number])]) },
  chair: { name: "Chair", footprint: "prop", cost: [["mat_plank", 2]],
    geometry: look([[box(0.5, 0.08, 0.5, 0, 0.48), oak], [box(0.5, 0.6, 0.07, 0, 0.8, -0.22), timber], ...[[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].map(([x, z]) => [box(0.06, 0.46, 0.06, x, 0.23, z), timber] as [BufferGeometry, number])]) },
  torch: { name: "Torch post", footprint: "prop", cost: [["mat_wood", 1], ["mat_coal", 1]],
    geometry: look([[new CylinderGeometry(0.05, 0.07, 1.5, 6).translate(0, 0.75, 0), timber], [new CylinderGeometry(0.1, 0.07, 0.16, 6).translate(0, 1.55, 0), ironC], [new ConeGeometry(0.1, 0.3, 6).translate(0, 1.78, 0), flame]]) },
  lantern: { name: "Lantern post", footprint: "prop", cost: [["mat_plank", 2], ["mat_iron", 1], ["mat_glass", 1]],
    geometry: look([[box(0.14, 2.3, 0.14, 0, 1.15), timber], [box(0.6, 0.08, 0.08, 0.25, 2.2), timber], [box(0.24, 0.3, 0.24, 0.48, 1.92), glassC], [box(0.28, 0.05, 0.28, 0.48, 2.09), ironC], [box(0.12, 0.14, 0.12, 0.48, 1.92), flame]]) },
  planter: { name: "Flower planter", footprint: "prop", cost: [["mat_plank", 2], ["herb_marigold", 2]],
    geometry: look([[box(1.2, 0.4, 0.5, 0, 0.2), timber], [box(1.1, 0.06, 0.42, 0, 0.4), 0x4a3424], ...[-0.4, -0.13, 0.13, 0.4].map((x, i) => [new ConeGeometry(0.12, 0.3, 6).translate(x, 0.56, 0), i % 2 ? 0xe8a83a : 0xd96a2b] as [BufferGeometry, number])]) },
  banner: { name: "Banner", footprint: "prop", cost: [["mat_plank", 2], ["mat_fibre", 4]],
    geometry: look([[box(0.1, 2.6, 0.1, 0, 1.3), timber], [box(0.8, 0.06, 0.06, 0, 2.5), timber], [box(0.7, 1.2, 0.03, 0, 1.85, 0.04), 0x7a2a2a], [box(0.3, 0.3, 0.035, 0, 1.95, 0.05), 0xd4a755]]) },
  /** SETL-01: a village needs a well (design bible §17.1). A stone ring, two posts, a windlass and a little roof. */
  well: { name: "Well", footprint: "prop", cost: [["mat_stone", 10], ["mat_wood", 4], ["mat_iron", 1]], collision: [[0, 0, 1.5, 1.5]],
    interaction: { label: "Draw water from the well", run: (c: PieceInteraction) => c.say("Cold, clean water. A village can grow around this.") },
    geometry: look([
      ...Array.from({ length: 10 }, (_, k) => {
        const a = (k / 10) * Math.PI * 2;
        return [box(0.46, 0.7, 0.22, 0, 0.35).rotateY(-a).translate(Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62), k % 3 ? grey : dark] as [BufferGeometry, number];
      }),
      [new CylinderGeometry(0.52, 0.52, 0.04, 14).translate(0, 0.5, 0), 0x2c4a5a],
      [box(0.12, 1.7, 0.12, -0.62, 0.85), timber], [box(0.12, 1.7, 0.12, 0.62, 0.85), timber],
      [new CylinderGeometry(0.07, 0.07, 1.3, 8).rotateZ(Math.PI / 2).translate(0, 1.45, 0), oak],
      [box(0.03, 0.5, 0.03, 0, 1.18), 0xb59a6a], [new CylinderGeometry(0.11, 0.09, 0.18, 8).translate(0, 0.86, 0), ironC],
      [box(1.6, 0.06, 0.62, 0, 0, 0).rotateX(-0.5).translate(0, 1.95, -0.27), timber], [box(1.6, 0.06, 0.62, 0, 0, 0).rotateX(0.5).translate(0, 1.95, 0.27), timber],
    ]) },
  /** A practice post with a turning arm (systems/quintain.ts). This plain shape stands in until its model has loaded (world/quintain-view.ts). */
  quintain: { name: "Quintain", footprint: "prop", cost: [["mat_wood", 8], ["mat_fibre", 4], ["mat_iron", 1]], collision: [[0, 0, 0.5, 0.5]],
    interaction: { label: "Steady the quintain", run: (c: PieceInteraction) => c.steady?.() },
    geometry: look([[box(0.24, 2.8, 0.24, 0, 1.4), timber], [box(1.3, 0.14, 0.14, 0, 0.07), timber], [box(0.14, 0.14, 1.3, 0, 0.07), timber],
      [box(2.9, 0.14, 0.14, 0.15, 2.87), oak], [box(0.4, 1.2, 0.4, -1.3, 2.1), 0xb59a6a]]) },
  /** Six arrows to an end (systems/archery-target.ts). This plain shape stands in until its model has loaded (world/archery-target-view.ts). */
  archery_target: { name: "Archery target", footprint: "prop", cost: [["mat_wood", 6], ["mat_fibre", 8]], collision: [[0, 0.05, 1.7, 0.6]],
    interaction: { label: "Archery target", run: (c: PieceInteraction) => c.pull?.() },
    geometry: look([[box(0.12, 1.95, 0.12, -0.7, 0.97), timber], [box(0.12, 1.95, 0.12, 0.7, 0.97), timber], [new CylinderGeometry(0.62, 0.62, 0.36, 18).rotateX(Math.PI / 2).translate(0, 1.32, 0.18), 0xb59a6a],
      [new CylinderGeometry(0.4, 0.4, 0.03, 18).rotateX(Math.PI / 2).translate(0, 1.32, 0.375), 0x8a2f24], [new CylinderGeometry(0.1, 0.1, 0.03, 12).rotateX(Math.PI / 2).translate(0, 1.32, 0.39), 0xd4a755]]) },
  /** Lit after dark, it calls raiders to the homestead (systems/raid.ts). This plain shape stands in until its model has loaded. */
  watchfire: { name: "Watchfire", footprint: "prop", cost: [["mat_wood", 6], ["mat_stone", 6], ["mat_iron", 2]], collision: [[0, 0, 0.7, 0.7]],
    interaction: { label: "Light the watchfire", run: (c: PieceInteraction) => c.light?.() },
    geometry: look([[box(0.12, 0.8, 0.12, 0, 0.4), ironC], [box(0.8, 0.1, 0.8, 0, 0.05), ironC], [box(0.7, 0.3, 0.7, 0, 0.85), ironC], [box(0.5, 0.12, 0.5, 0, 1), timber]]) },
};
for (const [kind, def] of Object.entries(STONE_PIECES)) registerPiece(kind, def);

/** How many stacks a storage piece holds (0 for anything else). */
export const storageOf = (kind: PieceKind) => BUILD[kind]?.storage ?? 0;
export const isWall = (kind: PieceKind) => !!BUILD[kind]?.wall;

/** Build-grid origin: cell lines at x = 2i, z = 2j - 1, so cell centres sit on odd x / even z — exactly where the legacy plot's cells were, so old saves migrate without moving. Mirrored in SQL (vm_home_point reads grid_z from vm_config). */
export const GRID_Z = -1;
export const pieceKinds = () => Object.keys(BUILD);
/**
 * A placed piece. i/j are 2 m grid cells on the world-origin grid (i = floor(x / 2),
 * j = floor(z / 2), with edge pieces rounding one axis — see snapPiece). x/z are the
 * piece's world centre, written by snapPiece for every new placement; pieces saved
 * before world-anchored building have no x/z and are migrated in readHomestead.
 */
export type Piece = { kind: PieceKind; i: number; j: number; turn: number; tier?: number; x?: number; z?: number; /** a gate standing open */ open?: boolean };
export const pieceTier = (p: Piece) => p.tier ?? 1;
export type Stock = { id: string; n: number };
export type Homestead = { pieces: Piece[]; chests: Record<string, Stock[]>; bed: string | null };
export type BuildAction =
  | { type: "place"; piece: Piece; terrain?: readonly number[] }
  | { type: "remove" | "rest" | "upgrade"; key: string }
  | { type: "deposit" | "withdraw"; key: string; id: string }
  /** `forced`: raiders broke it open, wherever its owner is */
  | { type: "gate"; key: string; open: boolean; forced?: boolean }
  /** an axe sharpened at a bench: takes what the wheel asks (systems/tool-care.ts) */
  | { type: "mend"; key: string; def: string };
export const emptyHomestead = (): Homestead => ({ pieces: [], chests: {}, bed: null });
export const edgePiece = (kind: PieceKind) => BUILD[kind]?.footprint === "edge";
export const pointInPlot = (x: number, z: number, margin = 0) =>
  x >= PLOT.x - margin && z >= PLOT.z - margin && x <= PLOT.x + PLOT.cells * PLOT.step + margin && z <= PLOT.z + PLOT.cells * PLOT.step + margin;

/** World point of a piece saved before world-anchored building (plot-relative i/j). */
export function legacyPiecePoint(p: Piece) {
  return {
    x: PLOT.x + (p.i + (edgePiece(p.kind) && p.turn % 2 ? 0 : 0.5)) * PLOT.step,
    z: PLOT.z + (p.j + (edgePiece(p.kind) && !(p.turn % 2) ? 0 : 0.5)) * PLOT.step,
  };
}

export function snapPiece(kind: PieceKind, x: number, z: number, turns: number): Piece {
  const turn = (turns % 4 + 4) % 4;
  const a = x / PLOT.step;
  const b = (z - GRID_Z) / PLOT.step;
  const i = edgePiece(kind) && turn % 2 ? Math.round(a) : Math.floor(a);
  const j = edgePiece(kind) && !(turn % 2) ? Math.round(b) : Math.floor(b);
  const piece: Piece = { kind, turn, i, j };
  const at = piecePoint(piece);
  piece.x = at.x;
  piece.z = at.z;
  return piece;
}

export function piecePoint(p: Piece) {
  if (typeof p.x === "number" && typeof p.z === "number") return { x: p.x, z: p.z };
  return {
    x: (p.i + (edgePiece(p.kind) && p.turn % 2 ? 0 : 0.5)) * PLOT.step,
    z: GRID_Z + (p.j + (edgePiece(p.kind) && !(p.turn % 2) ? 0 : 0.5)) * PLOT.step,
  };
}

/** A gate standing open: its posts, and the leaves folded back into the yard. */
const OPEN_GATE: NonNullable<PieceDef["collision"]> = [[-0.93, 0, 0.14, 0.3], [0.93, 0, 0.14, 0.3], [-0.87, 0.45, 0.08, 0.74], [0.87, 0.45, 0.08, 0.74]];
/** What of a standing piece is solid. */
export const collisionOf = (p: Piece) => (p.open && BUILD[p.kind].gate ? OPEN_GATE : BUILD[p.kind].collision) ?? [];
/** Whether x, z is in the opening of a gate: a strip through its middle, `reach` to either side of it. */
export function inGateway(p: Piece, x: number, z: number, half = 0.3, reach = 1.1): boolean {
  const at = piecePoint(p), side = p.turn % 2 === 1;
  return Math.abs(side ? z - at.z : x - at.x) < half && Math.abs(side ? x - at.x : z - at.z) < reach;
}

/** Whether a built wall stands between two points, so that a blow from one does not reach the other. A fence is struck over. */
export function wallBetween(pieces: readonly Piece[], ax: number, az: number, bx: number, bz: number): boolean {
  return pieces.some((p) => {
    if (!edgePiece(p.kind) || p.kind === "fence") return false;
    const at = piecePoint(p), side = p.turn % 2 === 1;
    if (Math.hypot(at.x - ax, at.z - az) > Math.max(8, Math.hypot(bx - ax, bz - az) + 2)) return false;
    return collisionOf(p).some(([ox0, oz0, w, d]) => {
      // a piece's own offsets turned to the world, as its colliders are
      const c = Math.round(Math.cos(p.turn * Math.PI / 2)), s = Math.round(Math.sin(p.turn * Math.PI / 2));
      const ox = ox0 * c + oz0 * s, oz = oz0 * c - ox0 * s;
      const cx = at.x + ox, cz = at.z + oz, hx = (side ? d : w) / 2, hz = (side ? w : d) / 2;
      // the part of the line from a to b that lies within the box, along each axis in turn
      let from = 0, to = 1;
      for (const [o, v, lo, hi] of [[ax, bx - ax, cx - hx, cx + hx], [az, bz - az, cz - hz, cz + hz]]) {
        if (Math.abs(v) < 1e-9) { if (o < lo || o > hi) return false; continue; }
        from = Math.max(from, Math.min((lo - o) / v, (hi - o) / v));
        to = Math.min(to, Math.max((lo - o) / v, (hi - o) / v));
      }
      return from <= to;
    });
  });
}

export function pieceKey(p: Piece) {
  const slot = edgePiece(p.kind) ? (p.turn % 2 ? "e" : "n") : BUILD[p.kind].footprint;
  return `${slot}:${p.i}:${p.j}`;
}

function inside(p: Piece) {
  if (!BUILD[p.kind] || ![p.i, p.j, p.turn].every(Number.isInteger) || p.turn < 0 || p.turn >= 4) return false;
  const at = piecePoint(p);
  return at.x >= WORLD_BOUNDS.minX && at.x <= WORLD_BOUNDS.maxX && at.z >= WORLD_BOUNDS.minZ && at.z <= WORLD_BOUNDS.maxZ;
}

export function piecesNear(plot: Homestead, kind: PieceKind | null, origin: { x: number; z: number }, radius: number) {
  return plot.pieces.filter((p) => {
    if (kind !== null && p.kind !== kind) return false;
    const at = piecePoint(p);
    return Math.hypot(at.x - origin.x, at.z - origin.z) <= radius;
  });
}

export function homesteadBed(plot: Homestead) {
  return plot.pieces.find((p) => p.kind === "bed" && pieceKey(p) === plot.bed);
}

function supports(wall: Piece, roof: Piece) {
  if (!isWall(wall.kind)) return false;
  return wall.turn % 2
    ? wall.j === roof.j && (wall.i === roof.i || wall.i === roof.i + 1)
    : wall.i === roof.i && (wall.j === roof.j || wall.j === roof.j + 1);
}

export function price(kind: PieceKind, salvage = false): Stock[] {
  return BUILD[kind].cost.map(([id, n]) => ({ id, n: salvage ? Math.floor(n / 2) : n })).filter(({ n }) => n > 0);
}

/** Max height variation (metres) a piece tolerates across its footprint. */
export const MAX_GROUND_VARIATION = 0.8;

export const TERRAIN_SAMPLE_COUNT = 5;
/**
 * Plausible ground heights (terrain.ts: roll ±6.5, hill +19, edge +16, river −4.2,
 * castle door terrace 7). Generous on purpose: it only rejects absurd values a
 * real heightfield can never produce, never a legitimate slope.
 */
export const TERRAIN_HEIGHT_MIN = -20;
export const TERRAIN_HEIGHT_MAX = 40;

/**
 * The heights terrainIssue samples: the footprint centre plus its four corners,
 * rotated by the piece's turn. Roofs sit on walls, not on terrain, so they carry
 * no samples. Rounded to 2dp — the payload the client sends with a place request,
 * so the server can re-check the same rule without any terrain of its own.
 */
export function terrainSamples(kind: PieceKind, at: { x: number; z: number }, turn: number, heightAt: (x: number, z: number) => number): number[] {
  if (!BUILD[kind] || BUILD[kind].footprint === "roof") return [];
  const yaw = turn * Math.PI / 2;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return ([[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([dx, dz]) =>
    Math.round(heightAt(at.x + dx * c + dz * s, at.z - dx * s + dz * c) * 100) / 100);
}

/**
 * Server-side terrain guard, run on the samples the client sends with a place
 * request: exactly 5 finite heights, each inside the plausible range, varying by
 * no more than MAX_GROUND_VARIATION. It cannot prove the client sampled real
 * terrain — a lying client can send flat numbers for steep ground, and nothing
 * short of terrain in the server can catch that — but it does stop accidental
 * and inconsistent placements (missing, short, non-finite or absurd samples, or
 * samples that admit the ground is too uneven) instead of trusting one value
 * blindly. Roofs skip it, exactly as the client-side check does.
 */
export function validateTerrainSamples(kind: PieceKind, samples: unknown): string | null {
  if (!BUILD[kind] || BUILD[kind].footprint === "roof") return null;
  if (!Array.isArray(samples) || samples.length !== TERRAIN_SAMPLE_COUNT) return "Terrain check missing.";
  let lo = Infinity;
  let hi = -Infinity;
  for (const h of samples) {
    if (typeof h !== "number" || !Number.isFinite(h)) return "Ground is too uneven here.";
    if (h < TERRAIN_HEIGHT_MIN || h > TERRAIN_HEIGHT_MAX) return "Those ground heights are not possible here.";
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return hi - lo > MAX_GROUND_VARIATION ? "Ground is too uneven here." : null;
}

/**
 * Terrain check for a candidate piece: samples the footprint corners (rotated by
 * the piece's turn) plus the centre through heightAt. Roofs sit on walls, not on
 * terrain, so they skip it. Returns an issue string or null.
 */
export function terrainIssue(kind: PieceKind, at: { x: number; z: number }, turn: number, heightAt: (x: number, z: number) => number): string | null {
  return validateTerrainSamples(kind, terrainSamples(kind, at, turn, heightAt));
}

export function placementIssue(plot: Homestead, p: Piece, count?: (id: string) => number) {
  if (!inside(p)) return "That is beyond the edge of the world.";
  if (plot.pieces.length >= BUILD_LIMIT) return "You have built as much as the land will hold.";
  const key = pieceKey(p);
  if (plot.pieces.some((q) => pieceKey(q) === key)) return "That snap point is occupied.";
  if (p.kind === "roof" && !plot.pieces.some((q) => supports(q, p))) return "A roof needs a wall or doorway along one edge.";
  if (count && price(p.kind).some(({ id, n }) => count(id) < n)) return "Not enough materials.";
  return null;
}

export function removalIssue(plot: Homestead, p: Piece) {
  if (plot.chests[pieceKey(p)]?.length) return "Empty the chest before removing it.";
  if (plot.pieces.some((q) => q.kind === "roof" && supports(p, q) && !plot.pieces.some((wall) => wall !== p && supports(wall, q))))
    return "Remove the supported roof first.";
  return null;
}

export function readHomestead(value: unknown): Homestead {
  const out = emptyHomestead();
  if (!value || typeof value !== "object") return out;
  const raw = value as Partial<Homestead>;
  const keys = new Set<string>();
  // oldKey -> newKey for pieces migrated off the legacy plot grid, so chest
  // contents and the bed respawn follow the piece to its new key.
  const remapped = new Map<string, string>();
  if (Array.isArray(raw.pieces)) for (const p of raw.pieces) {
    if (!p || !BUILD[p.kind] || ![p.i, p.j, p.turn].every(Number.isInteger) || p.turn < 0 || p.turn >= 4) continue;
    const tier = Number.isSafeInteger(p.tier) && p.tier! > 0 ? { tier: p.tier } : {};
    if (p.open === true && BUILD[p.kind].gate) Object.assign(tier, { open: true });
    let piece: Piece;
    let oldKey: string | null = null;
    if (typeof p.x === "number" && typeof p.z === "number" && Number.isFinite(p.x) && Number.isFinite(p.z)) {
      piece = { kind: p.kind, i: p.i, j: p.j, turn: p.turn, x: p.x, z: p.z, ...tier };
      if (!inside(piece)) continue;
    } else {
      // Legacy plot-relative save: the piece's world point comes from the old
      // plot origin; re-snap it onto the world-origin grid, keeping its place.
      oldKey = pieceKey(p as Piece);
      piece = snapPiece(p.kind, legacyPiecePoint(p as Piece).x, legacyPiecePoint(p as Piece).z, p.turn);
      piece = { ...piece, ...tier };
      if (!inside(piece)) continue;
      if (oldKey !== pieceKey(piece)) remapped.set(oldKey, pieceKey(piece));
    }
    if (keys.has(pieceKey(piece))) continue;
    keys.add(pieceKey(piece));
    out.pieces.push(piece);
    if (out.pieces.length === BUILD_LIMIT) break;
  }
  for (const p of out.pieces) {
    const key = pieceKey(p);
    const oldKey = [...remapped.entries()].find(([, next]) => next === key)?.[0];
    if (p.kind === "bed" && (raw.bed === key || (oldKey && raw.bed === oldKey))) out.bed = key;
    const stock = raw.chests?.[key] ?? (oldKey ? raw.chests?.[oldKey] : undefined);
    if (storageOf(p.kind) && Array.isArray(stock)) out.chests[key] = stock.filter((s) => s && typeof s.id === "string" && Number.isSafeInteger(s.n) && s.n > 0);
  }
  return out;
}
