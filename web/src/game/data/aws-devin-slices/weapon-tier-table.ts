// ============================================================
// PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval; do not claim canon.
// ============================================================

export interface WeaponTierEntry {
  id: string;
  tier: number;
  damage: number;
  swingSeconds: number;
  proposal: true;
}

export const WEAPON_TIER_TABLE: WeaponTierEntry[] = [
  {
    id: "weapon_rusty_cleaver",
    tier: 1,
    damage: 4,
    swingSeconds: 1.2,
    proposal: true,
  },
  {
    id: "weapon_iron_mace",
    tier: 2,
    damage: 8,
    swingSeconds: 1.0,
    proposal: true,
  },
  {
    id: "weapon_blackened_flail",
    tier: 3,
    damage: 14,
    swingSeconds: 0.9,
    proposal: true,
  },
  {
    id: "weapon_dread_halberd",
    tier: 4,
    damage: 22,
    swingSeconds: 1.4,
    proposal: true,
  },
  {
    id: "weapon_soulreaver_greatsword",
    tier: 5,
    damage: 30,
    swingSeconds: 1.6,
    proposal: true,
  },
];
