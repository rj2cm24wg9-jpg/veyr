/**
 * Backpack categories (HUD overhaul slice 2). The item table only knows broad kinds, so the bag
 * sorts by kind and splits the "mat" kind in two: what you gather or mine raw from the world
 * (Resources) and everything else (refined goods, creature parts and trophies: Materials).
 */
export type BagCat = "all" | "weapons" | "armour" | "consumables" | "materials" | "resources" | "quest" | "misc";

/** Category, its label, and an existing item icon that stands for it ("" = the bag glyph). */
export const BAG_CATS: readonly [BagCat, string, string][] = [
  ["all", "All", ""],
  ["weapons", "Weapons", "wpn_graveiron_sword"],
  ["armour", "Armour", "arm_gi_chest"],
  ["consumables", "Consumables", "cons_bandage"],
  ["materials", "Materials", "mat_steel"],
  ["resources", "Resources", "mat_wood"],
  ["quest", "Quest", "key_crown_shard"],
  ["misc", "Misc", "trk_hound_bell"],
];

/** Raw things gathered or mined from the world. Every other "mat" is a Material. */
export const RESOURCE_IDS: ReadonlySet<string> = new Set([
  "mat_wood", "mat_flint", "mat_fibre", "mat_stone", "mat_copper", "mat_iron", "mat_coal", "mat_wheat",
  "mat_black_iron", "mat_grave_iron", "mat_tin", "mat_silver", "mat_gold", "mat_oak", "mat_ironwood",
  "mat_soil", "mat_sand", "mat_clay", "mat_gravel", "mat_granite", "mat_slate", "mat_basalt",
  "herb_marigold", "herb_rotcap", "herb_widowsveil", "gem_amethyst", "gem_sapphire", "gem_ruby",
]);

export function bagCategory(kind: string, id: string): Exclude<BagCat, "all"> {
  switch (kind) {
    case "weapon": return "weapons";
    case "armour": return "armour";
    case "consumable": return "consumables";
    case "mat": return RESOURCE_IDS.has(id) ? "resources" : "materials";
    case "key": return "quest";
    default: return "misc";
  }
}

export function inBagCategory(cat: BagCat, kind: string, id: string): boolean {
  return cat === "all" || bagCategory(kind, id) === cat;
}
