// ============================================================
// PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval; do not claim canon.
// ============================================================

export const CRAFTING_STATION_TIERS = [
  {
    id: "station_ashen_anvil",
    tier: 1,
    maxRecipeTier: 3,
    upgradeInputs: ["iron_ingot", "charcoal"],
    proposal: true as const,
  },
  {
    id: "station_hollow_forge",
    tier: 2,
    maxRecipeTier: 6,
    upgradeInputs: ["steel_ingot", "brimite_shard", "dark_coal"],
    proposal: true as const,
  },
  {
    id: "station_dread_crucible",
    tier: 3,
    maxRecipeTier: 10,
    upgradeInputs: ["obsidian_plate", "wraith_ember"],
    proposal: true as const,
  },
  {
    id: "station_umbral_reliquary",
    tier: 4,
    maxRecipeTier: 15,
    upgradeInputs: ["void_crystal", "soul_ash", "doomsteel_bar"],
    proposal: true as const,
  },
] as const;
