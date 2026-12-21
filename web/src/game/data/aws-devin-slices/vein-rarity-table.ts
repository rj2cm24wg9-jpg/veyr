// ============================================================
// PROPOSAL DATA ONLY — not wired into the game.
// Awaiting main-lane approval before integration.
// Do not treat this as canon or reference it from live systems.
// ============================================================

export interface VeinRarityEntry {
  readonly materialId: string;
  readonly weight: number;
  readonly proposal: true;
}

export const VEIN_RARITY_TABLE: readonly VeinRarityEntry[] = [
  { materialId: "blackite-ore",       weight: 40, proposal: true },
  { materialId: "duskstone",          weight: 30, proposal: true },
  { materialId: "graveite-cluster",   weight: 15, proposal: true },
  { materialId: "hollow-iron",        weight: 10, proposal: true },
  { materialId: "wraith-silver",      weight:  4, proposal: true },
  { materialId: "doomgold-seam",      weight:  1, proposal: true },
] as const;
