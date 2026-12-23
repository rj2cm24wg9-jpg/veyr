import { ORES, type Ore } from "../data/mining.ts";
import { BLOCK_DEPTH, BLOCK_WIDTH, neighbours, type Block, type Excavation, type Vec } from "./excavation.ts";

/**
 * What the starter cut is made of. Every block is stone unless it lies in one of these fixed pockets, so a dug world
 * keeps its geology with nothing extra to save. Copper breaks the surface as the clue; tin and coal are buried, and
 * coal is too hard for a Stone Pick: the copper above it makes the pick that takes it.
 */
export const POCKETS: readonly { ore: Ore; blocks: readonly Block[] }[] = [
  { ore: "copper", blocks: [[-36, 8, 0], [-36, 8, 1], [-35, 8, 0], [-35, 8, 1], [-35, 8, 2], [-34, 8, 2]] },
  { ore: "tin", blocks: [[-34, 12, 2], [-33, 12, 1], [-33, 12, 2], [-33, 11, 2]] },
  { ore: "coal", blocks: [[-35, 10, 3], [-35, 10, 4], [-34, 10, 3], [-34, 10, 4], [-35, 9, 4], [-35, 11, 4]] },
];

const buried = new Map(POCKETS.flatMap(({ ore, blocks }) => blocks.map((b) => [b.join(","), ore] as const)));

export const oreAt = (b: Block): Ore => buried.get(b.join(",")) ?? "stone";
export const blockYield = (ore: Ore): [item: string, count: number] => [ORES[ore].item, ore === "stone" ? 1 : 2];

export type Nugget = { ore: Ore; host: boolean; at: Vec; size: number; turn: number };
const NUGGETS_PER_FACE = 7;
export const MAX_NUGGETS = buried.size * 6 * NUGGETS_PER_FACE;

const jitter = (...n: number[]) => {
  const v = Math.sin(n.reduce((sum, x, i) => sum + x * [127.1, 311.7, 74.7, 53.3, 191.9][i], 0)) * 43758.5453;
  return v - Math.floor(v);
};

/** Ore lumps half sunk in every face of a pocket that is open to the air: the turf above it, or a cut beside it. */
export function exposedNuggets(field: Excavation): Nugget[] {
  const out: Nugget[] = [];
  for (const { ore, blocks } of POCKETS) for (const b of blocks) {
    if (field.removed(b)) continue;
    neighbours(b).forEach((next, face) => {
      if (next[2] >= 0 && !field.removed(next)) return;
      for (let n = 0; n < NUGGETS_PER_FACE; n++) {
        const r = (salt: number) => jitter(...b, face * 7 + n, salt);
        // the seven spread along the face, so they read as a band rather than a heap
        let u = (n + 0.2 + 0.6 * r(1)) / NUGGETS_PER_FACE, v = 0.12 + 0.76 * r(2), depth = 0.2 + 0.6 * r(3);
        const [di, dj, dk] = [next[0] - b[0], next[1] - b[1], next[2] - b[2]];
        if (di) [u, v] = [di > 0 ? 1 : 0, u];
        else if (dj) v = dj > 0 ? 1 : 0;
        else depth = dk > 0 ? 1 : 0;
        const x = (b[0] + u) * BLOCK_WIDTH, z = (b[1] + v) * BLOCK_WIDTH;
        // every third lump is the rock the ore sits in
        const host = n % 3 === 1;
        out.push({ ore, host, at: [x, field.height(x, z) - (b[2] + depth) * BLOCK_DEPTH, z], size: (host ? 0.17 : 0.08) + 0.09 * r(4), turn: r(5) * 6.28 });
      }
    });
  }
  return out;
}
