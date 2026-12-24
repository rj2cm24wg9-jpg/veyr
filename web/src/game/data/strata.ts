/**
 * What the ground is made of, block by block. Everything here is a pure function of a block's place, so
 * nothing about untouched ground is ever saved: a world keeps only what its players dug out or put back.
 *
 * Pick power uses the numbers the ore seams already use (data/mining.ts): 2 breaks stone, copper and tin,
 * 3 coal, 4 iron, silver and gold, 6 black iron and the hard gems, 7 grave iron. 0 is bare hands.
 */
import { ORES, type Ore } from "./mining.ts";

export type Earth = "soil" | "clay" | "sand" | "gravel" | "stone" | "granite" | "slate" | "basalt";
export type Matter = Earth | Ore;
export type MatterDef = {
  /** Stored in saves for blocks put back by hand. Never renumber. */
  code: number;
  name: string; item: string; yield: number;
  /** Pick power needed; 0 can be dug with bare hands. */
  tier: number;
  /** Strength: blows from a tool of exactly this tier. */
  hits: number;
  color: number;
  /** How the surface is drawn: loose earth or cut rock, 0..1. */
  rock: number;
  sound: "earth" | "stone" | "ore";
};

const earth = (code: number, name: string, item: string, tier: number, hits: number, color: number, rock: number): MatterDef =>
  ({ code, name, item, yield: 1, tier, hits, color, rock, sound: rock > 0.5 ? "stone" : "earth" });
const ore = (code: number, name: string, id: Ore): MatterDef =>
  ({ code, name, item: ORES[id].item, yield: Math.min(2, ORES[id].yield), tier: ORES[id].tier, hits: ORES[id].hits, color: ORES[id].color, rock: 1, sound: "ore" });

export const MATTER: Record<Matter, MatterDef> = {
  soil: earth(1, "Soil", "mat_soil", 0, 2, 0x6b5138, 0),
  clay: earth(2, "Clay", "mat_clay", 0, 3, 0x9a6a4c, 0.1),
  sand: earth(3, "Sand", "mat_sand", 0, 2, 0xb39a69, 0),
  gravel: earth(4, "Gravel", "mat_gravel", 0, 3, 0x7f776c, 0.35),
  stone: earth(5, "Stone", "mat_stone", 2, 3, 0x8a8378, 1),
  granite: earth(6, "Granite", "mat_granite", 3, 4, 0x7d6f6b, 1),
  slate: earth(7, "Slate", "mat_slate", 4, 5, 0x565b66, 1),
  basalt: earth(8, "Basalt", "mat_basalt", 6, 6, 0x3c3a42, 1),
  copper: ore(20, "Copper", "copper"), tin: ore(21, "Tin", "tin"), coal: ore(22, "Coal", "coal"),
  amethyst: ore(23, "Amethyst", "amethyst"), iron: ore(24, "Iron", "iron"), silver: ore(25, "Silver", "silver"),
  gold: ore(26, "Gold", "gold"), blackiron: ore(27, "Black Iron", "blackiron"), sapphire: ore(28, "Sapphire", "sapphire"),
  ruby: ore(29, "Ruby", "ruby"), graveiron: ore(30, "Grave Iron", "graveiron"),
};
export const MATTER_BY_CODE = new Map(Object.entries(MATTER).map(([id, d]) => [d.code, id as Matter]));
/** Ground a player can carry and put back, by item. Ore is never put back as a paying block. */
export const PLACEABLE = new Map(Object.entries(MATTER).filter(([, d]) => d.code < 20).map(([id, d]) => [d.item, id as Earth]));
export const isOre = (m: Matter) => MATTER[m].code >= 20;
/** Of the pack's room for materials, how much plain rubble leaves for ore. */
export const ORE_ROOM = 12;
/** Would a heap on the ground fit a pack carrying `load` of `limit`? Rubble is left lying once only the room kept for ore remains. */
export function heapFits(item: string, count: number, load: number, limit: number) {
  const dug = Object.keys(MATTER) as Matter[];
  const rubble = dug.some((m) => MATTER[m].item === item && !isOre(m)) && !dug.some((m) => MATTER[m].item === item && isOre(m));
  return load + count <= limit && (!rubble || load < limit - ORE_ROOM);
}

/** The five layers, by metres below the grass. Each is harder than the last. */
export const LAYERS = [
  { name: "The Topsoil Workings", top: 0 }, { name: "The Granite Deep", top: 9 }, { name: "The Slate Halls", top: 18 },
  { name: "The Basalt Dark", top: 27 }, { name: "The Undergrave", top: 36 },
] as const;
export const layerAt = (depth: number) => { let n = 0; while (n + 1 < LAYERS.length && depth >= LAYERS[n + 1].top) n++; return n; };

export function hash3(x: number, y: number, z: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** Smooth 3D value noise, 0..1. */
export function noise3(x: number, y: number, z: number, seed: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k);
  const h = (a: number, b: number, c: number) => hash3(i + a, j + b, k + c, seed);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u), mix(h(0, 1, 0), h(1, 1, 0), u), v),
    mix(mix(h(0, 0, 1), h(1, 0, 1), u), mix(h(0, 1, 1), h(1, 1, 1), u), v), w);
}

/** Veins sit one to a cell of this size, so a miner is never far from one and never tripping over them. */
const VEIN = 6;
const LODES: readonly (readonly [Ore, number])[][] = [
  [["copper", 5], ["tin", 3], ["coal", 2]],
  [["coal", 4], ["iron", 3], ["amethyst", 1], ["tin", 2]],
  [["iron", 4], ["silver", 3], ["gold", 2], ["amethyst", 1]],
  [["blackiron", 4], ["gold", 2], ["sapphire", 1], ["ruby", 1]],
  [["graveiron", 5], ["blackiron", 2], ["ruby", 1], ["sapphire", 1]],
];

/** The ore in a block, if a vein runs through it. `depth` is metres below the grass at the block's middle. */
export function oreAt(i: number, j: number, l: number, depth: number, seed: number): Ore | null {
  if (depth < 2) return null;
  const a = Math.floor(i / VEIN), b = Math.floor(j / VEIN), c = Math.floor(l / VEIN);
  if (hash3(a, b, c, seed + 1) > 0.62) return null;
  const at = (n: number, cell: number) => (cell + 0.22 + 0.56 * hash3(a, b, c, seed + n)) * VEIN;
  const dx = i + 0.5 - at(2, a), dy = (j + 0.5 - at(3, b)) * 1.35, dz = l + 0.5 - at(4, c);
  // a vein leans: longer along one level direction
  const t = hash3(a, b, c, seed + 5) * Math.PI, along = dx * Math.cos(t) + dz * Math.sin(t), across = dz * Math.cos(t) - dx * Math.sin(t);
  const size = 1.05 + 0.75 * hash3(a, b, c, seed + 6);
  if (Math.hypot(along * 0.6, across * 1.1, dy) > size) return null;
  // the vein's own depth picks its ore, so one vein is one metal
  const lodes = LODES[layerAt(Math.max(2, depth + (j + 0.5 - at(3, b))))];
  let pick = hash3(a, b, c, seed + 7) * lodes.reduce((n, [, w]) => n + w, 0);
  for (const [id, w] of lodes) if ((pick -= w) < 0) return id;
  return lodes[0][0];
}

/** The plain ground in a block: soil on top, pockets of clay, sand and gravel, then ever harder rock. */
export function earthAt(i: number, j: number, l: number, depth: number, seed: number): Earth {
  const wander = (noise3(i * 0.13, 0, l * 0.13, seed + 20) - 0.5) * 2;
  if (depth < 1) return "soil";
  if (depth < 2.6 + wander * 1.2) {
    const pocket = noise3(i * 0.17, j * 0.3, l * 0.17, seed + 21);
    return pocket > 0.66 ? "clay" : pocket < 0.32 ? "sand" : "soil";
  }
  const d = depth + wander * 1.6;
  if (d < LAYERS[1].top) return noise3(i * 0.21, j * 0.35, l * 0.21, seed + 22) > 0.7 ? "gravel" : "stone";
  if (d < LAYERS[2].top) return noise3(i * 0.16, j * 0.3, l * 0.16, seed + 23) > 0.6 ? "stone" : "granite";
  if (d < LAYERS[3].top) return "slate";
  return "basalt";
}

export function matterAt(i: number, j: number, l: number, depth: number, seed: number, season = 0): Matter {
  const m = oreAt(i, j, l, depth, seed) ?? earthAt(i, j, l, depth, seed);
  if (!season || depth < 3 || isOre(m) || MATTER[m].rock < 1 || hash3(i, j, l, seed + 100 + season) > REGROWN) return m;
  const lodes = LODES[layerAt(depth)];
  let pick = hash3(l, i, j, seed + 101 + season) * lodes.reduce((n, [, w]) => n + w, 0);
  for (const [id, w] of lodes) if ((pick -= w) < 0) return id;
  return m;
}
/** Worked rock slowly yields again: each season a few plain blocks, in old tunnel walls too, turn to ore. No hole is filled. */
const REGROWN = 0.005;
export const SEASON_DAYS = 3;

/** Old hollows: long winding tubes that open into chambers, never within 5 m of the grass. */
export function hollowAt(i: number, j: number, l: number, depth: number, seed: number) {
  if (depth < 5 || depth > 43) return false;
  const a = noise3(i * 0.075, j * 0.13, l * 0.075, seed + 30) - 0.5;
  if (Math.abs(a) > 0.11) return false;
  const b = noise3(i * 0.075, j * 0.13, l * 0.075, seed + 31) - 0.5;
  const wide = 0.052 + 0.05 * Math.max(0, noise3(i * 0.03, j * 0.05, l * 0.03, seed + 32) - 0.45) * 2;
  return Math.hypot(a, b) < wide;
}

/** Blows one swing is worth: none below the tier, one at it, faster for every tier beyond. */
export const blow = (m: Matter, power: number) => (power < MATTER[m].tier ? 0 : 1 + (power - MATTER[m].tier) * 0.5);
export const blowsFor = (m: Matter, power: number) => { const b = blow(m, power); return b ? Math.ceil(MATTER[m].hits / b) : Infinity; };
