// ---------------------------------------------------------------
// PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval; do not claim canon.
// ---------------------------------------------------------------

export interface SeedCropRow {
  id: string;
  growMinutes: number;
  yieldQty: number;
  tier: number;
  proposal: true;
}

export const SEED_CROP_TABLE: SeedCropRow[] = [
  { id: "crop_ashwheat",       growMinutes: 45,  yieldQty: 3, tier: 1,  proposal: true },
  { id: "crop_gallowroot",     growMinutes: 90,  yieldQty: 2, tier: 3,  proposal: true },
  { id: "crop_blightmallow",   growMinutes: 180, yieldQty: 4, tier: 5,  proposal: true },
  { id: "crop_gravebloom",     growMinutes: 360, yieldQty: 1, tier: 8,  proposal: true },
  { id: "crop_ironcorn",       growMinutes: 60,  yieldQty: 5, tier: 2,  proposal: true },
  { id: "crop_dusknettle",     growMinutes: 240, yieldQty: 2, tier: 10, proposal: true },
  { id: "crop_hollowgourd",    growMinutes: 480, yieldQty: 1, tier: 12, proposal: true },
  { id: "crop_wormwood_black", growMinutes: 720, yieldQty: 1, tier: 15, proposal: true },
];
