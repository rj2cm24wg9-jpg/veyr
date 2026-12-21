/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval before integration.
 * Do not treat these values as canon.
 */

export interface EnchantmentCostEntry {
  readonly id: string;
  readonly tier: number;
  readonly essenceQty: number;
  readonly proposal: true;
}

export const ENCHANTMENT_COST_TABLE: readonly EnchantmentCostEntry[] = [
  { id: "enchant_hollow_sigil",       tier: 1,  essenceQty: 5,    proposal: true },
  { id: "enchant_ashen_ward",         tier: 3,  essenceQty: 18,   proposal: true },
  { id: "enchant_blighted_edge",      tier: 5,  essenceQty: 40,   proposal: true },
  { id: "enchant_dreadforge_rune",    tier: 7,  essenceQty: 75,   proposal: true },
  { id: "enchant_soulpyre_brand",     tier: 9,  essenceQty: 130,  proposal: true },
  { id: "enchant_graveborn_mantle",   tier: 11, essenceQty: 210,  proposal: true },
  { id: "enchant_voidthorn_crest",    tier: 13, essenceQty: 320,  proposal: true },
  { id: "enchant_abyssal_coronation", tier: 15, essenceQty: 500,  proposal: true },
];
