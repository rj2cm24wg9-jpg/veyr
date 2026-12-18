/**
 * The archer's path: bow tiers in the order you make them. Every bow after the first is reworked
 * from the bow before it (its recipe consumes that bow), so the path is a chain of upgrades and not
 * eight separate purchases. Stats live in `items.ts`; recipes in `RECIPES`; shot rules in
 * `systems/combat/bow.ts`.
 */
import { ITEMS, RECIPES, type ItemDef, type RecipeDef } from "./items.ts";

export const ARCHER_PATH = ["wpn_hunting_bow", "wpn_oak_longbow", "wpn_horn_recurve", "wpn_ironwood_warbow", "wpn_ember_bow", "wpn_moonsilver_bow", "wpn_ashsteel_bow", "wpn_veyrite_bow"] as const;
export type BowId = (typeof ARCHER_PATH)[number];

export const isBow = (item: Pick<ItemDef, "family"> | undefined): boolean => item?.family === "bow";

/** The recipe that makes this bow. */
export const bowRecipe = (id: string): RecipeDef | undefined => RECIPES.find((r) => r.out === id);

/** The next bow on the path from this one, and the recipe that reworks it, or null at the top (or for a non-path item). */
export function nextBow(id: string): { item: ItemDef; recipe: RecipeDef } | null {
  const i = (ARCHER_PATH as readonly string[]).indexOf(id);
  if (i < 0 || i >= ARCHER_PATH.length - 1) return null;
  const nid = ARCHER_PATH[i + 1];
  const recipe = bowRecipe(nid);
  return recipe ? { item: ITEMS[nid], recipe } : null;
}

/** Where a bow stands on the path (1-based), or 0 for anything else. */
export const bowRank = (id: string): number => (ARCHER_PATH as readonly string[]).indexOf(id) + 1;
