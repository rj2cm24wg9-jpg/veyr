// ============================================================
// PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval; do not claim canon.
// ============================================================

export interface ExcavationStaminaCost {
  id: string;
  materialId: string;
  staminaPerBlock: number;
  swingSeconds: number;
  proposal: true;
}

export const EXCAVATION_STAMINA_COSTS: ExcavationStaminaCost[] = [
  {
    id: "dig_loose_crypt_soil",
    materialId: "loose_crypt_soil",
    staminaPerBlock: 2,
    swingSeconds: 0.8,
    proposal: true,
  },
  {
    id: "dig_gravestone_rubble",
    materialId: "gravestone_rubble",
    staminaPerBlock: 5,
    swingSeconds: 1.4,
    proposal: true,
  },
  {
    id: "dig_catacomb_stone",
    materialId: "catacomb_stone",
    staminaPerBlock: 9,
    swingSeconds: 2.2,
    proposal: true,
  },
  {
    id: "dig_blackiron_ore",
    materialId: "blackiron_ore",
    staminaPerBlock: 14,
    swingSeconds: 3.0,
    proposal: true,
  },
  {
    id: "dig_cursed_bedite",
    materialId: "cursed_bedite",
    staminaPerBlock: 22,
    swingSeconds: 4.5,
    proposal: true,
  },
];
