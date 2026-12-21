/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval before integration.
 * Do not treat these values as canon.
 */

export interface MiningYieldEntry {
  readonly materialId: string;
  readonly baseYield: number;
  readonly bonusChance: number;
  readonly proposal: true;
}

export const MINING_YIELD_TABLE: readonly MiningYieldEntry[] = [
  { materialId: "shadow-iron-ore",    baseYield: 3,  bonusChance: 0.10, proposal: true },
  { materialId: "cursed-coal",        baseYield: 5,  bonusChance: 0.05, proposal: true },
  { materialId: "blighted-copper",    baseYield: 2,  bonusChance: 0.15, proposal: true },
  { materialId: "doomstone",          baseYield: 1,  bonusChance: 0.25, proposal: true },
  { materialId: "wretched-tin",       baseYield: 4,  bonusChance: 0.08, proposal: true },
  { materialId: "grave-silver",       baseYield: 2,  bonusChance: 0.20, proposal: true },
] as const;
