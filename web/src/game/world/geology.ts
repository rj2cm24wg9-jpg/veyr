import { ORES, seamDamage } from "../data/mining.ts";
import type { Block } from "./excavation.ts";

/**
 * What the ground of the Old Cut (W02's starter patch) is made of. The layout is authored, not rolled: the save
 * stores only which blocks are gone, so the same block must be the same rock on every load.
 *
 * The seam is meant to be followed. Copper breaks the surface at the east lip, dips west one step per column,
 * passes a pocket of tin, and lies on coal that a Stone Pick cannot break: the copper buys the pick that does.
 */
export type Rock = "stone" | "copper" | "tin" | "coal";

const SEAMS: Record<Exclude<Rock, "stone">, readonly Block[]> = {
  copper: [
    [-33, 8, 0], [-33, 8, 1], [-34, 8, 1], [-34, 8, 2], [-35, 8, 2], [-35, 8, 3], [-36, 8, 3], [-34, 9, 2], [-35, 9, 3], [-36, 9, 3],
    // a second lens nothing on the surface hints at
    [-35, 11, 3], [-35, 11, 4], [-34, 11, 4], [-34, 12, 4],
  ],
  tin: [[-36, 7, 3], [-36, 7, 4], [-35, 7, 3], [-35, 7, 4]],
  coal: [[-34, 8, 3], [-35, 8, 4], [-36, 8, 4], [-35, 9, 4], [-36, 9, 4], [-35, 8, 5]],
};

const at = new Map<string, Rock>();
for (const [rock, blocks] of Object.entries(SEAMS)) for (const b of blocks) at.set(b.join(","), rock as Rock);

/** Where ore shows at the surface, before anyone has dug. */
export const OUTCROPS: readonly { block: Block; rock: Rock }[] =
  [...at].map(([k, rock]) => ({ block: k.split(",").map(Number) as Block, rock })).filter((o) => o.block[2] === 0);

export const rockAt = (b: Block): Rock => at.get(b.join(",")) ?? "stone";

export const breaksRock = (rock: Rock, pickTier: number) => seamDamage(rock, pickTier) > 0;

/** What one block gives, by existing item ids. Ore comes away with a little of the rock around it. */
export const rockYield = (rock: Rock): [string, number][] =>
  rock === "stone" ? [[ORES.stone.item, 1]] : [[ORES[rock].item, 2], [ORES.stone.item, 1]];
