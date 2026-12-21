// ============================================================
// PROPOSAL data only – not wired into the game.
// Awaiting main-lane approval; do not claim canon.
// ============================================================

export interface ArmourTierEntry {
  id: string;
  tier: number;
  defence: number;
  weight: number;
  proposal: true;
}

export const ARMOUR_TIER_TABLE: ArmourTierEntry[] = [
  { id: "armour_ragged_gambeson",    tier: 1, defence:  4, weight:  3, proposal: true },
  { id: "armour_boiled_leather",     tier: 2, defence:  8, weight:  6, proposal: true },
  { id: "armour_chainmail_hauberk",  tier: 3, defence: 14, weight: 12, proposal: true },
  { id: "armour_blackened_plate",    tier: 4, defence: 22, weight: 20, proposal: true },
  { id: "armour_dreadknight_plate",  tier: 5, defence: 30, weight: 28, proposal: true },
];
