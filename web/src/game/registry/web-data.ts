import { TRADES } from "../content.ts";
import { BASE_STATIONS } from "../data/base-stations.ts";
import { BOSSES } from "../data/bosses.ts";
import { FINDS } from "../data/explore.ts";
import { BASE_ITEMS, BASE_RECIPES, ITEM_DEFS, RECIPES } from "../data/items.ts";
import { ORES, SEAMS, VEINS, seamDrops } from "../data/mining.ts";
import { NAME_ALL } from "../data/naming.ts";
import { QUESTS } from "../data/quests.ts";
import { SHOPS } from "../data/shops.ts";
import { CACHE_DEFS, MOB_LOOT, NODE_DEFS, nodeTool } from "../data/world.ts";
import { STATIONS } from "../data/zones.ts";
import type { Registry } from "./validate.ts";

const ids = (drops: readonly (readonly [string, ...unknown[]])[]) => drops.map(([id]) => id);

export const webRegistry: Registry = {
  items: [...ITEM_DEFS, ...BASE_ITEMS],
  recipes: [...RECIPES, ...BASE_RECIPES],
  stations: ["hand", ...new Set(STATIONS.map(({ kind }) => kind)), ...Object.keys(BASE_STATIONS)],
  virtualItems: ["wpn_fists"],
  sources: [
    { id: "character:starter", drops: ["arm_cloth"] },
    ...NODE_DEFS.map((node) => ({
      id: `node:${node.id}`, drops: [node.item],
      gate: node.tier >= 2 ? { tool: nodeTool(node) as "axe" | "pick", tier: node.tier } : undefined,
    })),
    ...SEAMS.map(({ id, ore }) => ({
      id: `seam:${id}`, drops: ids(seamDrops(ore, ORES[ore].tier)),
      gate: { tool: "pick" as const, tier: ORES[ore].tier, equipped: true },
    })),
    ...VEINS.map(({ id, tier, loot }) => ({
      id: `vein:${id}`, drops: ids(loot), gate: { tool: "pick" as const, tier },
    })),
    ...CACHE_DEFS.map(({ id, items }) => ({ id: `cache:${id}`, drops: ids(items) })),
    ...FINDS.filter(({ loot }) => loot?.length).map(({ id, loot }) => ({ id: `find:${id}`, drops: ids(loot ?? []) })),
    { id: "find:all-grave-names", drops: ids(NAME_ALL) },
    ...Object.entries(MOB_LOOT).map(([kind, loot]) => ({
      id: `mob:${kind}`, drops: ids(loot.filter(([, count, chance]) => count > 0 && chance > 0)),
    })),
    ...Object.values(BOSSES).map(({ id, rewards }) => ({ id: `boss:${id}`, drops: ids(rewards) })),
    ...QUESTS.map(({ id, rewards, steps }) => ({
      id: `quest:${id}`, drops: ids(rewards.items),
      inputs: steps.flatMap((step) => step.item && (step.k === "give" || step.k === "have") ? [step.item.split("|")] : []),
    })),
    ...SHOPS.map(({ id, stock }) => ({ id: `shop:${id}`, drops: ids(stock) })),
    ...TRADES.map(({ id, give, get }) => ({
      id: `trade:${id}`, drops: [get.id], inputs: give.map(({ id }) => [id]),
    })),
  ],
};
