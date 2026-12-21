/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval; do not claim canon.
 */

export interface RefiningInput {
  itemId: string;
  qty: number;
}

export interface RefiningRecipe {
  id: string;
  outputId: string;
  inputs: RefiningInput[];
  station: string;
  proposal: true;
}

export const REFINING_RECIPES: RefiningRecipe[] = [
  {
    id: "refine_pig_iron",
    outputId: "pig_iron_ingot",
    inputs: [{ itemId: "bog_ore", qty: 3 }, { itemId: "charcoal", qty: 1 }],
    station: "bloomery",
    proposal: true,
  },
  {
    id: "refine_dark_steel",
    outputId: "dark_steel_ingot",
    inputs: [{ itemId: "pig_iron_ingot", qty: 2 }, { itemId: "brimite_flux", qty: 1 }],
    station: "crucible_forge",
    proposal: true,
  },
  {
    id: "refine_sanctified_oil",
    outputId: "sanctified_oil",
    inputs: [{ itemId: "rendered_tallow", qty: 2 }, { itemId: "grave_ash", qty: 1 }],
    station: "alchemists_bench",
    proposal: true,
  },
  {
    id: "refine_warded_plank",
    outputId: "warded_plank",
    inputs: [{ itemId: "rotwood_log", qty: 4 }],
    station: "sawyers_block",
    proposal: true,
  },
];
