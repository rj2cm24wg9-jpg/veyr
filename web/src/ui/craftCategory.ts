/**
 * Crafting categories (HUD overhaul slice 3), sorted by what a recipe makes. Picks are Tools;
 * Structures are the homestead's station upgrades, which the crafting screen lists beside recipes.
 */
import { PLAY_ITEMS } from "../game/data/items.ts";

export type CraftCat = "all" | "weapons" | "armour" | "tools" | "consumables" | "structures" | "materials" | "misc";

/** Category, its label, and an existing item icon for it ("" = a glyph the screen draws). */
export const CRAFT_CATS: readonly [CraftCat, string, string][] = [
  ["all", "All", ""],
  ["weapons", "Weapons", "wpn_graveiron_sword"],
  ["armour", "Armour", "arm_gi_chest"],
  ["tools", "Tools", "wpn_iron_pick"],
  ["consumables", "Consumables", "cons_bandage"],
  ["structures", "Structures", ""],
  ["materials", "Materials", "mat_steel"],
  ["misc", "Misc", "trk_hound_bell"],
];

export function craftCategory(out: string): Exclude<CraftCat, "all" | "structures"> {
  const d = PLAY_ITEMS[out];
  if (!d) return "misc";
  if (d.kind === "weapon") return d.moveset.includes("pick") ? "tools" : "weapons";
  if (d.kind === "armour") return "armour";
  if (d.kind === "consumable") return "consumables";
  if (d.kind === "mat") return "materials";
  return "misc";
}

/** How many times the recipe can be made from what is held (at least 1 when it can be made at all). */
export function craftableTimes(inputs: readonly { n: number; have: number }[]): number {
  if (!inputs.length) return 0;
  return Math.max(0, Math.min(...inputs.map((i) => Math.floor(i.have / Math.max(1, i.n)))));
}

/**
 * Why a homestead recipe is locked, unless the screen already says it. The lock can be the same words as the
 * "Unlocks at level N" line or, beside the station, a restatement of "Needs <station>".
 */
export function craftLockNote(c: { stationLock?: string; locked: boolean; level: number }, stationShown?: string): string | null {
  if (!c.stationLock) return null;
  if (c.locked && c.stationLock === `Unlocks at level ${c.level}`) return null;
  if (stationShown && c.stationLock === `Requires ${stationShown}`) return null;
  return c.stationLock;
}
