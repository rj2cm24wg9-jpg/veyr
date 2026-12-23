import { ORES } from "../data/mining.ts";
import { BLOCK_WIDTH, neighbours, type Block, type Excavation } from "./excavation.ts";
import { POCKETS } from "./excavationOre.ts";

/**
 * Prospecting (W11). Whoever has forged their own Copper Pick can hammer a sounding stake into the starter cut; it
 * answers for the nearest pocket still buried, by quarter and by near or far, and never says which ore. Three stand at
 * a time, so where to put them is the puzzle, and two answers cross where the ore lies.
 */
export const STAKE_LIMIT = 3;
export const STAKE_COST = { id: "mat_wood", n: 1 };
/** The recipe whose personal craft unlocks it: a pick bought or borrowed does not. */
export const STAKE_UNLOCK = "recipe_copper_pick";
export const STAKE_TIER = 3;
export const STAKE_GAP = 1.4;
export const SOUND_RANGE = 14;
export const SOUND_NEAR = 6;
/** How deep a stake hears, in layers. */
export const SOUND_LAYERS = 6;

/** pocket: which of POCKETS answered (saved, so POCKETS is only ever added to at its end), or -1 for silence. */
export type Stake = { x: number; z: number; pocket: number };
export type Bearing = "north" | "south" | "east" | "west" | "below";
export type Reading = { bearing: Bearing; near: boolean };

const middle = (n: number) => (n + 0.5) * BLOCK_WIDTH;
const cell = (n: number) => Math.floor(n / BLOCK_WIDTH);
const open = (field: Excavation, b: Block) => b[2] < 0 || field.removed(b);

/** Is any of this pocket in sight, or already taken? Then it needs no finding. */
export const pocketFound = (field: Excavation, pocket: number) =>
  POCKETS[pocket].blocks.some((b) => field.removed(b) || neighbours(b).some((n) => open(field, n)));

export const oreHidden = (field: Excavation) => POCKETS.some((_, i) => !pocketFound(field, i));

const guarded = (field: Excavation, i: number, j: number) => field.protectedVolume(field.volume([i, j, 0]));

/** Does the straight line between two points cross a protected column? Corners count: the answer is kept back. */
function crossesProtected(field: Excavation, x: number, z: number, tx: number, tz: number) {
  const steps = Math.ceil(Math.hypot(tx - x, tz - z) / 0.25) || 1;
  for (let s = 0; s <= steps; s++) if (guarded(field, cell(x + (tx - x) * s / steps), cell(z + (tz - z) * s / steps))) return true;
  return false;
}

/** The pocket a stake here answers for, or -1. Too hard, too deep, guarded, found and empty ground all sound alike. */
export function listen(field: Excavation, x: number, z: number, pickTier: number): number {
  let best = SOUND_RANGE, heard = -1;
  POCKETS.forEach(({ ore, blocks }, pocket) => {
    if (pickTier < ORES[ore].tier || pocketFound(field, pocket)) return;
    for (const [i, j, k] of blocks) {
      if (k >= SOUND_LAYERS) continue;
      const d = Math.hypot(middle(i) - x, middle(j) - z);
      if (d >= best || crossesProtected(field, x, z, middle(i), middle(j))) continue;
      best = d;
      heard = pocket;
    }
  });
  return heard;
}

/** What a stake says: the quarter its ore lies in (north is +z, as on the map and the compass), and whether it is near. Null when the ground gave no answer. */
export function reading({ x, z, pocket }: Stake): Reading | null {
  const blocks = POCKETS[pocket]?.blocks;
  if (!blocks) return null;
  if (blocks.some(([i, j]) => cell(x) === i && cell(z) === j)) return { bearing: "below", near: true };
  const [i, j] = blocks.reduce((a, b) => (Math.hypot(middle(b[0]) - x, middle(b[1]) - z) < Math.hypot(middle(a[0]) - x, middle(a[1]) - z) ? b : a));
  const dx = middle(i) - x, dz = middle(j) - z;
  const bearing = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? "east" : "west") : dz > 0 ? "north" : "south";
  return { bearing, near: Math.hypot(dx, dz) <= SOUND_NEAR };
}

export function readingText(r: Reading | null, found = false): string {
  if (found) return "ore found";
  if (!r) return "no answer";
  return r.bearing === "below" ? "ore below" : `ore ${r.bearing}, ${r.near ? "near" : "far"}`;
}

/** Why a stake cannot stand here, or null. */
export function stakeIssue(field: Excavation, stakes: readonly Stake[], x: number, z: number): string | null {
  const { minX, maxX, minZ, maxZ } = field.patch;
  if (!(x >= minX && x < maxX && z >= minZ && z < maxZ)) return "The starter cut ends here.";
  if (guarded(field, cell(x), cell(z))) return "This ground is protected.";
  if (stakes.length >= STAKE_LIMIT) return `All ${STAKE_LIMIT} stakes are out. Pull one up first.`;
  if (stakes.some((s) => Math.hypot(s.x - x, s.z - z) < STAKE_GAP)) return "Too close to another stake.";
  return null;
}

/** Reads a save back, keeping only stakes that could have been planted. */
export function readStakes(field: Excavation, value: unknown): Stake[] {
  const out: Stake[] = [];
  if (Array.isArray(value)) for (const s of value) {
    if (!Array.isArray(s) || s.length !== 3 || !s.every(Number.isFinite)) continue;
    const [x, z, pocket] = s as [number, number, number];
    if (!stakeIssue(field, out, x, z)) out.push({ x, z, pocket: POCKETS[pocket] ? pocket : -1 });
  }
  return out;
}
