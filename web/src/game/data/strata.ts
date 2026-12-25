/**
 * What the ground is made of, block by block. Everything here is a pure function of a block's place, so
 * nothing about untouched ground is ever saved: a world keeps only what its players dug out or put back.
 *
 * Pick power uses the numbers the ore seams already use (data/mining.ts): 2 breaks stone, copper and tin,
 * 3 coal, 4 iron, silver and gold, 6 black iron and the hard gems, 7 grave iron. 0 is bare hands.
 */
import { ORES, type Ore } from "./mining.ts";

export type Earth = "soil" | "clay" | "sand" | "gravel" | "stone" | "granite" | "slate" | "basalt";
/** The ores that lie in the open ground. The rest grow in their own caves and nowhere else (data/caves.ts). */
export type Lode = Exclude<Ore, "stone" | "duskquartz" | "blightsilver" | "rimeglass" | "emberite" | "veyrheart">;
export type Matter = Earth | Lode;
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
const ore = (code: number, name: string, id: Lode): MatterDef =>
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
  // in the rock coal is dark, or it would pass for silver, and copper is a greyed verdigris: the bright green of its picture glows in warm light
  copper: { ...ore(20, "Copper", "copper"), color: 0x7ab396 }, tin: ore(21, "Tin", "tin"), coal: { ...ore(22, "Coal", "coal"), color: 0x474655 },
  amethyst: ore(23, "Amethyst", "amethyst"), iron: ore(24, "Iron", "iron"), silver: ore(25, "Silver", "silver"),
  gold: ore(26, "Gold", "gold"), blackiron: ore(27, "Black Iron", "blackiron"), sapphire: ore(28, "Sapphire", "sapphire"),
  ruby: ore(29, "Ruby", "ruby"), graveiron: ore(30, "Grave Iron", "graveiron"),
};
export const MATTER_BY_CODE = new Map(Object.entries(MATTER).map(([id, d]) => [d.code, id as Matter]));
/** Ground a player can carry and put back, by item. Ore is never put back as a paying block. */
export const PLACEABLE = new Map(Object.entries(MATTER).filter(([, d]) => d.code < 20).map(([id, d]) => [d.item, id as Earth]));
export const isOre = (m: Matter) => MATTER[m].code >= 20;
/** Whether a deposit standing on the grass is of an ore that also lies below. */
export const isLode = (kind: string): kind is Lode => Object.hasOwn(MATTER, kind) && isOre(kind as Matter);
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

/** Which ores each layer holds, and how often a vein there is one of them. How they lie is in world/geology.ts. */
export const LODES: readonly (readonly [Lode, number])[][] = [
  [["copper", 46], ["tin", 28], ["coal", 26]],
  [["iron", 38], ["coal", 30], ["tin", 14], ["amethyst", 10], ["copper", 8]],
  [["silver", 38], ["iron", 32], ["gold", 17], ["amethyst", 13]],
  [["blackiron", 48], ["gold", 22], ["sapphire", 16], ["ruby", 14]],
  [["graveiron", 54], ["blackiron", 20], ["ruby", 13], ["sapphire", 13]],
];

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

/** The share of plain rock that turns to ore each season. */
export const REGROWN = 0.005;
export const SEASON_DAYS = 3;

/** Blows one swing is worth: none below the tier, one at it, faster for every tier beyond. */
export const blow = (m: Matter, power: number) => (power < MATTER[m].tier ? 0 : 1 + (power - MATTER[m].tier) * 0.5);
export const blowsFor = (m: Matter, power: number) => { const b = blow(m, power); return b ? Math.ceil(MATTER[m].hits / b) : Infinity; };
