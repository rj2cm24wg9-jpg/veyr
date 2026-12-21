// ---------------------------------------------------------------
// PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval; do not claim canon.
// ---------------------------------------------------------------

export interface OreTierEntry {
  id: string;
  tier: number;
  hardness: number;
  proposal: true;
}

export const ORE_TIER_TABLE: OreTierEntry[] = [
  { id: "ore_rusted_slag",       tier: 1,  hardness: 10,  proposal: true },
  { id: "ore_blighted_copper",   tier: 3,  hardness: 25,  proposal: true },
  { id: "ore_hollow_iron",       tier: 5,  hardness: 50,  proposal: true },
  { id: "ore_cursed_silver",     tier: 7,  hardness: 90,  proposal: true },
  { id: "ore_dreadstone",        tier: 10, hardness: 160, proposal: true },
  { id: "ore_abyssal_darksteel", tier: 14, hardness: 300, proposal: true },
];
