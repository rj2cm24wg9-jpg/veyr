// ---------------------------------------------------------------
// PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval; do not claim canon.
// ---------------------------------------------------------------

export interface OreSmeltingYield {
  id: string;
  inputId: string;
  outputId: string;
  outputQty: number;
  fuelQty: number;
  seconds: number;
  proposal: true;
}

export const ORE_SMELTING_YIELDS: OreSmeltingYield[] = [
  {
    id: "smelt_crude_iron",
    inputId: "crude_iron_ore",
    outputId: "wrought_iron_ingot",
    outputQty: 1,
    fuelQty: 2,
    seconds: 30,
    proposal: true,
  },
  {
    id: "smelt_dark_copper",
    inputId: "dark_copper_ore",
    outputId: "blackened_copper_ingot",
    outputQty: 1,
    fuelQty: 1,
    seconds: 20,
    proposal: true,
  },
  {
    id: "smelt_shadow_tin",
    inputId: "shadow_tin_ore",
    outputId: "shadow_tin_ingot",
    outputQty: 2,
    fuelQty: 1,
    seconds: 25,
    proposal: true,
  },
  {
    id: "smelt_blighted_gold",
    inputId: "blighted_gold_ore",
    outputId: "cursed_gold_ingot",
    outputQty: 1,
    fuelQty: 3,
    seconds: 45,
    proposal: true,
  },
  {
    id: "smelt_ashen_silver",
    inputId: "ashen_silver_ore",
    outputId: "pallid_silver_ingot",
    outputQty: 1,
    fuelQty: 2,
    seconds: 35,
    proposal: true,
  },
];
