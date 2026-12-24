import type { ItemDef } from "../data/items.ts";
import { armourCode, armourLook } from "./gear.ts";

/** Sets that have a suit of their own to draw but share a style letter with another set in the older five-letter code. */
const OWN: Record<string, string> = { home_bronze: "z", home_silver: "v", home_gold: "o", rimeglass: "v" };
const SLOTS = ["head", "chest", "hands", "legs", "feet"];

/**
 * The five suits someone wears, a letter for each of head, chest, hands, legs and feet: the letters of `armourCode`, and
 * z bronze, v silver, o gilded, c the gold circlet. Drawn by engine/people.ts; other players receive it beside the older code.
 */
export function suitCode(worn: ItemDef[]): string {
  const code = [...armourCode(armourLook(worn))];
  for (const it of worn) {
    const own = it.id === "arm_home_gold_circlet" ? "c" : OWN[it.id.split("_").slice(1, -1).join("_")], at = SLOTS.indexOf(it.slot);
    if (it.kind === "armour" && own && at >= 0) code[at] = own;
  }
  return code.join("");
}
