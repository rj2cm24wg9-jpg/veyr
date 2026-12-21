/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval; do not claim canon.
 */

export interface ConsumableRecipe {
  id: string;
  outputId: string;
  inputs: string[];
  seconds: number;
  proposal: true;
}

export const CONSUMABLE_RECIPES: ConsumableRecipe[] = [
  {
    id: "brew_bloodmead",
    outputId: "bloodmead_flask",
    inputs: ["wild_honey", "crimson_herb"],
    seconds: 30,
    proposal: true,
  },
  {
    id: "brew_gravebile",
    outputId: "gravebile_vial",
    inputs: ["rotbloom_petal", "crypt_water", "bone_dust"],
    seconds: 45,
    proposal: true,
  },
  {
    id: "brew_ironhide_draught",
    outputId: "ironhide_draught",
    inputs: ["blackiron_shavings", "swamp_moss"],
    seconds: 60,
    proposal: true,
  },
  {
    id: "brew_wraithveil_tonic",
    outputId: "wraithveil_tonic",
    inputs: ["phantom_ash", "nightshade_extract", "hollow_water"],
    seconds: 90,
    proposal: true,
  },
];
