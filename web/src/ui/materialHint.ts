/**
 * Where a missing crafting material comes from, in one line, read from the same tables the game spawns,
 * drops and sells from. Gathering first, then mining seams, making it, hunting, bosses and shops.
 */
import { BOSSES } from "../game/data/bosses.ts";
import { BEASTS } from "../game/data/codex.ts";
import { BASE_RECIPES, ITEMS, RECIPES } from "../game/data/items.ts";
import { ORES, pickFor, SEAMS } from "../game/data/mining.ts";
import { NIGHT_SLOTS } from "../game/data/night.ts";
import { SHOPS } from "../game/data/shops.ts";
import { MOB_LOOT, MOB_SPAWNS, NODE_DEFS } from "../game/data/world.ts";
import { STATION_NAMES, ZONES, type ZoneId, STATIONS, type Station } from "../game/data/zones.ts";

const order = Object.keys(ZONES);
// short enough for one line on a phone: "Hearthfen & the Giant Forest" is Hearthfen
const at = (z: ZoneId) => ZONES[z].name.split(" & ")[0].replace(/^The /, "the ");
const earliest = <T extends { zone: ZoneId }>(list: readonly T[]) => [...list].sort((a, b) => order.indexOf(a.zone) - order.indexOf(b.zone))[0];

/** The first axe that bites this tier, one you can make or buy ahead of a soulbound reward. */
const axeFor = (tier: number) => Object.values(ITEMS).filter((d) => d.moveset.includes("axe") && d.kind === "weapon" && d.tier >= tier)
  .sort((a, b) => Number(a.soulbound) - Number(b.soulbound) || a.tier - b.tier || a.name.localeCompare(b.name))[0]?.name;

const withTool = (tool: string | null | undefined) => (tool ? ` with ${/^[AEIOU]/.test(tool) ? "an" : "a"} ${tool}` : "");
/** A tool made from the very material: no way to get the first of it. */
const needsItself = (tool: string | null | undefined, id: string) => !!tool && RECIPES.some((r) => ITEMS[r.out]?.name === tool && r.inputs.some((i) => i.id === id));

/** Mined or gathered, or null when there is nowhere to, or the tool that does it is made of this. */
function dug(id: string): string | null {
  const nodes = NODE_DEFS.filter((n) => n.item === id);
  const node = earliest(nodes.filter((n) => !n.seal)) ?? earliest(nodes);
  if (node) {
    if (node.tier < 2) return `Gather in ${at(node.zone)}`;
    const tool = node.kind === "wood" ? axeFor(node.tier) : pickFor(node.tier);
    return needsItself(tool, id) ? null : `${node.kind === "wood" ? "Chop" : "Mine"} in ${at(node.zone)}${withTool(tool)}`;
  }
  const ores = Object.entries(ORES).filter(([, o]) => o.item === id).map(([k]) => k);
  const seam = earliest(SEAMS.filter((s) => ores.includes(s.ore)));
  if (!seam) return null;
  const tool = pickFor(ORES[seam.ore].tier);
  return needsItself(tool, id) ? null : `Mine a seam in ${at(seam.zone)}${withTool(tool)}`;
}

/**
 * Who drops it, best first: creatures that stand about by day before the night's, the nearer land first,
 * then where the most of it walks (a herd of deer before the one redcap or the cave bear).
 */
function hunts(id: string) {
  const found = new Map<string, { kind: string; zone: ZoneId; night: boolean; placed: boolean; worth: number }>();
  const all = [...MOB_SPAWNS.map(([, kind, , , zone]) => ({ kind: kind as string, zone, night: false, placed: true })),
    ...NIGHT_SLOTS.map((s) => ({ kind: s.kind as string, zone: s.zone, night: s.when === "night", placed: false }))];
  for (const s of all) {
    for (const [item, n, chance] of MOB_LOOT[s.kind] ?? []) {
      if (item !== id) continue;
      const key = `${s.kind} ${s.zone} ${s.placed}`;
      found.set(key, { ...s, worth: (found.get(key)?.worth ?? 0) + n * chance });
    }
  }
  return [...found.values()].sort((a, b) => Number(b.placed) - Number(a.placed) || order.indexOf(a.zone) - order.indexOf(b.zone) || b.worth - a.worth);
}

/** Every other way: made, dropped or won. */
function otherwise(id: string): string | null {
  const made = RECIPES.find((r) => r.out === id);
  if (made) return made.station === "hand" ? "Make it from your bag" : `Make it at the ${STATION_NAMES[made.station].toLowerCase()}`;
  if (BASE_RECIPES.some((r) => r.out === id)) return "Make it at your homestead";
  const hunt = hunts(id)[0];
  if (hunt) return `Dropped by ${BEASTS[hunt.kind]?.name ?? hunt.kind}${hunt.night ? " at night" : ""} in ${at(hunt.zone)}`;
  const boss = earliest(Object.values(BOSSES).filter((b) => b.rewards.some(([i]) => i === id)));
  return boss ? `Won from ${boss.name.split(",")[0]}` : null;
}

export function materialHint(id: string): string | null {
  const shop = earliest(SHOPS.filter((s) => s.stock.some(([i]) => i === id)));
  const tool = NODE_DEFS.filter((n) => n.item === id && n.tier >= 2).map((n) => (n.kind === "wood" ? axeFor(n.tier) : pickFor(n.tier)))[0];
  // ore you cannot dig yet, but can buy: send them to the counter, not to a fight
  if (shop && needsItself(tool, id)) return `Sold at ${shop.name}`;
  const found = dug(id) ?? otherwise(id);
  if (!shop) return found;
  if (!found) return `Sold at ${shop.name}`;
  // a counter in another land is no help while there is a way to it here
  const elsewhere = order.some((z) => z !== shop.zone && found.includes(`in ${at(z as ZoneId)}`));
  return elsewhere ? found : `${found} · also sold at ${shop.name}`;
}

/** Which counter or fire to walk to for a recipe: the one in this land if there is one. */
export function stationHint(kind: string, here?: ZoneId): string | null {
  const station = STATIONS.find((s) => s.kind === kind && s.zone === here) ?? STATIONS.find((s) => s.kind === kind);
  if (!station) return null;
  const name = station.name === STATION_NAMES[station.kind as Station] ? `the ${station.name}` : station.name.replace(/^The /, "the ");
  return `${name} in ${at(station.zone)}`;
}

/**
 * A recipe made at a piece the player builds, and they are not at one. `need` is "Home Forge · Tier 2";
 * `upgradable` names the Tier 1 pieces within reach, which the crafting list offers to upgrade.
 */
export function homesteadHint(need: string, upgradable: readonly string[]): string {
  const [piece, tier] = need.split(" · Tier ");
  if (tier !== "1" && upgradable.includes(piece)) return `Upgrade this ${piece} to Tier ${tier}: it is in the list`;
  const which = tier === "1" ? piece : `Tier ${tier} ${piece}`;
  return `Craft this at your ${which} in ${at("over")}. None yet? Open Homestead`;
}
