// ============================================================
// PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval; do not claim canon.
// ============================================================

export interface ExcavationToolTier {
  id: string;
  tier: number;
  digSpeedMultiplier: number;
  durability: number;
  proposal: true;
}

export const EXCAVATION_TOOL_TIERS: ExcavationToolTier[] = [
  {
    id: "tool_rusted_pickaxe",
    tier: 1,
    digSpeedMultiplier: 1.0,
    durability: 80,
    proposal: true,
  },
  {
    id: "tool_gravedigger_spade",
    tier: 3,
    digSpeedMultiplier: 1.6,
    durability: 150,
    proposal: true,
  },
  {
    id: "tool_wrought_iron_mattock",
    tier: 5,
    digSpeedMultiplier: 2.5,
    durability: 300,
    proposal: true,
  },
  {
    id: "tool_blacksteel_bore",
    tier: 8,
    digSpeedMultiplier: 4.0,
    durability: 500,
    proposal: true,
  },
  {
    id: "tool_cursed_auger",
    tier: 11,
    digSpeedMultiplier: 6.5,
    durability: 750,
    proposal: true,
  },
  {
    id: "tool_abyssal_excavator",
    tier: 14,
    digSpeedMultiplier: 10.0,
    durability: 1200,
    proposal: true,
  },
];
