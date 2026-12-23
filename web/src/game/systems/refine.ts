import { BASE_STATIONS, type BaseStation } from "../data/base-stations.ts";
import { BASE_RECIPES, PLAY_ITEMS, RECIPES } from "../data/items.ts";
import type { Ore } from "../data/mining.ts";

/**
 * From a stone tool to bronze, read off the recipes themselves: stone breaks copper, copper makes the pick that bites
 * coal, and copper, tin and coal make bronze. Says only what to do next; it grants and locks nothing.
 */
export type RefineStep = {
  id: "stone" | "ore" | "forge" | "furnace" | "smelt" | "bronze";
  text: string;
  sub: string;
  /** what to walk to: ore in the ground (`short`: every ore still wanted), a village station, or your own homestead */
  at: { ore: Ore; short: Ore[] } | { station: "bench" | "forge" } | { home: BaseStation };
};

type Need = { id: string; n: number };
const recipe = (id: string) => [...RECIPES, ...BASE_RECIPES].find((r) => r.id === id)!;
const STONE_PICK = recipe("recipe_stone_pick"), COPPER_PICK = recipe("recipe_copper_pick");
const BAR = recipe("recipe_home_bronze_bar"), BRONZE_PICK = recipe("recipe_home_bronze_pick");
const BRONZE = ["wpn_home_bronze_pick", "arm_home_bronze_shield"];
const BARS = BRONZE_PICK.inputs.find((i) => i.id === BAR.out)!.n;
const ORE_OF: Record<string, Ore> = { mat_stone: "stone", mat_copper: "copper", mat_tin: "tin", mat_coal: "coal" };
const cost = (station: BaseStation): Need[] => BASE_STATIONS[station].cost.map(([id, n]) => ({ id, n }));
const sum = (needs: readonly Need[]) => {
  const all = new Map<string, number>();
  for (const { id, n } of needs) all.set(id, (all.get(id) ?? 0) + n);
  return [...all].map(([id, n]) => ({ id, n }));
};

export type RefineCtx = { count: (id: string) => number; pickTier: number; level: number; built: (kind: string) => boolean };

export function refineStep({ count, pickTier, level, built }: RefineCtx): RefineStep | null {
  const list = (needs: readonly Need[]) => needs.map((i) => `${PLAY_ITEMS[i.id].name} ${Math.min(count(i.id), i.n)}/${i.n}`).join(" · ");
  const missing = (needs: readonly Need[]) => needs.find((i) => count(i.id) < i.n);
  const mine = (needs: readonly Need[], why: string): RefineStep | null => {
    const first = needs.find((i) => ORE_OF[i.id] && count(i.id) < i.n);
    if (!first) return null;
    return { id: "ore", text: `Mine ${PLAY_ITEMS[first.id].name.toLowerCase()}`, sub: `${why} · ${list(needs)}`, at: { ore: ORE_OF[first.id], short: needs.filter((i) => ORE_OF[i.id] && count(i.id) < i.n).map((i) => ORE_OF[i.id]) } };
  };
  if (pickTier > 3 || BRONZE.some((id) => count(id) > 0)) return null;
  if (pickTier < 2) return { id: "stone", text: "Make a Stone Pick", sub: `Workbench · ${list(STONE_PICK.inputs)}`, at: { station: "bench" } };
  if (pickTier < 3) {
    const dig = mine(COPPER_PICK.inputs, "For a Copper Pick");
    if (dig) return dig;
    const early = level < (COPPER_PICK.level ?? 1);
    return { id: "forge", text: early ? "Copper enough for a better pick" : "Forge a Copper Pick", sub: early ? `Mara's Forge takes the order at level ${COPPER_PICK.level}` : `Mara's Forge · ${list(COPPER_PICK.inputs)}`, at: { station: "forge" } };
  }
  const bars = count(BAR.out);
  if (bars >= BARS) {
    const bench = !built(BASE_STATIONS.base_workbench.kind), saw = !built(BASE_STATIONS.base_sawmill.kind);
    const planks = missing(BRONZE_PICK.inputs.filter((i) => i.id !== BAR.out));
    if (planks && saw) return { id: "bronze", text: "Build a Sawmill", sub: `Bronze tools want planks · ${list(cost("base_sawmill"))}`, at: { home: "base_sawmill" } };
    if (planks) return { id: "bronze", text: "Saw planks for the haft", sub: `Your Sawmill · ${list(BRONZE_PICK.inputs)}`, at: { home: "base_sawmill" } };
    if (bench) return { id: "bronze", text: "Build a Home Workbench", sub: `Bronze is worked at your own bench · ${list(cost("base_workbench"))}`, at: { home: "base_workbench" } };
    return { id: "bronze", text: "Make a Bronze Pick", sub: `Your Home Workbench · ${list(BRONZE_PICK.inputs)}`, at: { home: "base_workbench" } };
  }
  const batches = Math.ceil((BARS - bars) / (BAR.n ?? 1));
  const ore = BAR.inputs.map((i) => ({ id: i.id, n: i.n * batches }));
  if (built(BASE_STATIONS.base_furnace.kind)) return missing(BAR.inputs)
    ? mine(ore, "For your furnace")
    : { id: "smelt", text: "Smelt Bronze Bars", sub: `Your Stone Furnace · ${list(BAR.inputs)}`, at: { home: "base_furnace" } };
  const stones = cost("base_furnace");
  return missing(stones)
    ? mine(sum([...stones, ...ore]), "For a Stone Furnace and bronze")
    : { id: "furnace", text: "Build a Stone Furnace", sub: `Build mode, on open ground · ${list(stones)}`, at: { home: "base_furnace" } };
}
