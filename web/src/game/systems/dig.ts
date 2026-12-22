import { BASE_STATIONS } from "../data/base-stations.ts";
import { BASE_RECIPES, PLAY_ITEMS, RECIPES } from "../data/items.ts";

/**
 * The Old Cut's ladder, read off the recipes themselves: a Stone Pick opens the ground, its copper makes the pick that
 * bites coal, and copper, tin and coal make bronze. Says only what to do next; it grants and locks nothing.
 */
export type DigStep = { id: "stone" | "copper" | "forge" | "coal" | "furnace" | "smelt" | "bench"; text: string; sub: string; at: "cut" | "bench" | "forge" | "home" };

type Need = { id: string; n: number };
const recipe = (id: string) => [...RECIPES, ...BASE_RECIPES].find((r) => r.id === id)!;
const STONE_PICK = recipe("recipe_stone_pick"), COPPER_PICK = recipe("recipe_copper_pick");
const BAR = recipe("recipe_home_bronze_bar"), BRONZE_PICK = recipe("recipe_home_bronze_pick");
const BRONZE = ["wpn_home_bronze_pick", "arm_home_bronze_shield"];
const BARS = BRONZE_PICK.inputs.find((i) => i.id === BAR.out)!.n;
const cost = (station: "base_furnace" | "base_sawmill" | "base_workbench"): Need[] => BASE_STATIONS[station].cost.map(([id, n]) => ({ id, n }));

export type DigCtx = { count: (id: string) => number; pickTier: number; level: number; built: (kind: string) => boolean };

export function digStep({ count, pickTier, level, built }: DigCtx): DigStep | null {
  const list = (needs: readonly Need[]) => needs.map((i) => `${PLAY_ITEMS[i.id].name} ${Math.min(count(i.id), i.n)}/${i.n}`).join(" · ");
  const short = (needs: readonly Need[]) => needs.filter((i) => count(i.id) < i.n);
  if (BRONZE.some((id) => count(id) > 0) || pickTier > 3) return null;
  if (pickTier < 2) return { id: "stone", text: "Make a Stone Pick", sub: `Workbench · ${list(STONE_PICK.inputs)}`, at: "bench" };
  if (pickTier < 3) {
    const copper = COPPER_PICK.inputs.filter((i) => i.id === "mat_copper");
    if (short(copper).length) return { id: "copper", text: "Dig for copper", sub: `The Old Cut · follow the green-stained rock down · ${list(copper)}`, at: "cut" };
    if (level < (COPPER_PICK.level ?? 1)) return { id: "forge", text: "Copper enough for a better pick", sub: `The forge takes the order at level ${COPPER_PICK.level}`, at: "forge" };
    return { id: "forge", text: "Forge a Copper Pick", sub: `Mara's Forge, in the village · ${list(COPPER_PICK.inputs)}`, at: "forge" };
  }
  const bars = count(BAR.out);
  if (bars >= BARS) {
    const needs = [...BRONZE_PICK.inputs, ...(["base_workbench", "base_sawmill"] as const).filter((s) => !built(BASE_STATIONS[s].kind)).flatMap(cost)];
    return { id: "bench", text: "Make a Bronze Pick or shield", sub: `Your own workbench; planks from a Sawmill · ${list(needs.filter((n, i) => needs.findIndex((x) => x.id === n.id) === i))}`, at: "home" };
  }
  const batches = Math.ceil((BARS - bars) / (BAR.n ?? 1));
  const furnace = built(BASE_STATIONS.base_furnace.kind);
  const ore = BAR.inputs.map((i) => ({ id: i.id, n: i.n * batches }));
  if (furnace) return short(BAR.inputs).length
    ? { id: "coal", text: "Dig for the furnace", sub: `The Old Cut · ${list(ore)}`, at: "cut" }
    : { id: "smelt", text: "Smelt Bronze Bars", sub: `Your Stone Furnace · ${list(BAR.inputs)}`, at: "home" };
  const all = [...cost("base_furnace")];
  for (const i of ore) {
    const same = all.find((x) => x.id === i.id);
    if (same) same.n += i.n;
    else all.push(i);
  }
  return short(all).length
    ? { id: "coal", text: "Cut the coal under the copper", sub: `The Old Cut · for a Stone Furnace and bronze · ${list(all)}`, at: "cut" }
    : { id: "furnace", text: "Build a Stone Furnace", sub: "Build mode (B) on level ground, such as the plot south of Hearthfen · then smelt bronze", at: "home" };
}
