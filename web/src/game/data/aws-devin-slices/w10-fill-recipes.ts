// ⚠ PROPOSAL data only — not wired into the game, awaiting main-lane approval.
// Do not claim canon. Dark-medieval themed fill recipes for W10.

export const W10_FILL_RECIPES = [
  {
    id: "fill_recipe_grave_soil",
    outputId: "fill_grave_soil",
    inputs: [{ itemId: "rotted_earth", qty: 3 }],
    station: "bonewright_bench",
    proposal: true as const,
  },
  {
    id: "fill_recipe_crypt_mortar",
    outputId: "fill_crypt_mortar",
    inputs: [
      { itemId: "limestone_dust", qty: 2 },
      { itemId: "ashen_water", qty: 1 },
    ],
    station: "stonecutter_slab",
    proposal: true as const,
  },
  {
    id: "fill_recipe_marsh_sludge",
    outputId: "fill_marsh_sludge",
    inputs: [{ itemId: "bog_clay", qty: 4 }],
    station: "mire_cauldron",
    proposal: true as const,
  },
  {
    id: "fill_recipe_charnel_loam",
    outputId: "fill_charnel_loam",
    inputs: [
      { itemId: "bone_meal", qty: 2 },
      { itemId: "peat_ash", qty: 1 },
    ],
    station: "plague_mixing_barrel",
    proposal: true as const,
  },
] as const;
