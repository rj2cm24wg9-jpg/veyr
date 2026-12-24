/**
 * Where a missing crafting material comes from, in one line, read from the same tables the game spawns,
 * drops and sells from. Gathering first, then mining seams, making it, hunting, bosses and shops.
 */
import { BOSSES } from "../game/data/bosses.ts";
import { BEASTS } from "../game/data/codex.ts";
import { BASE_RECIPES, ITEMS, RECIPES } from "../game/data/items.ts";
import { ORES, pickFor, SEAMS } from "../game/data/mining.ts";
import { NIGHT_SLOTS } from "../game/data/night.ts";
import { LAYERS, MATTER, PLACEABLE } from "../game/data/strata.ts";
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

/** Where the player stands and what they carry, when the screen knows. */
export type Seeker = { zone: ZoneId; items: readonly { id: string; equipped: boolean }[] };

/** This land's if it has one, else the earliest. */
const nearest = <T extends { zone: ZoneId }>(list: readonly T[], here?: ZoneId) => list.find((x) => x.zone === here) ?? earliest(list);

/**
 * The verb and the tool: "Mine in Hearthfen with your Stone Pick", or what to do first. A node only asks
 * for the tool in the bag; a seam wants it in hand.
 */
function work(verb: string, land: string, axe: boolean, tier: number, seam: boolean, tool: string | null | undefined, seeker?: Seeker) {
  if (!seeker) return `${verb} in ${land}${withTool(tool)}`;
  const owned = seeker.items
    .flatMap((i) => (ITEMS[i.id] && ITEMS[i.id].tier >= tier && (axe ? ITEMS[i.id].family === "axe" : ITEMS[i.id].moveset.includes("pick")) ? [{ ...ITEMS[i.id], equipped: i.equipped }] : []))
    .sort((a, b) => Number(b.equipped) - Number(a.equipped) || b.tier - a.tier)[0];
  if (!owned) {
    if (!tool) return `${verb} in ${land}`;
    const make = RECIPES.some((r) => ITEMS[r.out]?.name === tool);
    return `First ${make ? "make" : "get"} ${/^[AEIOU]/.test(tool) ? "an" : "a"} ${tool}, then ${verb.toLowerCase()} in ${land}`;
  }
  return seam && !owned.equipped ? `Equip your ${owned.name}, then ${verb.toLowerCase()} in ${land}` : `${verb} in ${land} with your ${owned.name}`;
}

/** Mined or gathered, or null when there is nowhere to, or the tool that does it is made of this. */
function dug(id: string, seeker?: Seeker): string | null {
  const nodes = NODE_DEFS.filter((n) => n.item === id);
  const node = nearest(nodes.filter((n) => !n.seal), seeker?.zone) ?? nearest(nodes, seeker?.zone);
  if (node) {
    if (node.tier < 2) return `Gather in ${at(node.zone)}`;
    const tool = node.kind === "wood" ? axeFor(node.tier) : pickFor(node.tier);
    return needsItself(tool, id) ? null : work(node.kind === "wood" ? "Chop" : "Mine", at(node.zone), node.kind === "wood", node.tier, false, tool, seeker);
  }
  const ores = Object.entries(ORES).filter(([, o]) => o.item === id).map(([k]) => k);
  const seam = nearest(SEAMS.filter((s) => ores.includes(s.ore)), seeker?.zone);
  if (!seam) return null;
  const tool = pickFor(ORES[seam.ore].tier);
  if (needsItself(tool, id)) return null;
  const line = work("Mine", at(seam.zone), false, ORES[seam.ore].tier, true, tool, seeker);
  return line.replace(/(Mine|mine) in /, "$1 a seam in ");
}

/**
 * Who drops it, best first: creatures that stand about by day before the night's, the nearer land first,
 * then where the most of it walks (a herd of deer before the one redcap or the cave bear).
 */
function hunts(id: string, here?: ZoneId) {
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
  return [...found.values()].sort((a, b) => Number(b.placed) - Number(a.placed) || Number(b.zone === here) - Number(a.zone === here) || order.indexOf(a.zone) - order.indexOf(b.zone) || b.worth - a.worth);
}

/** Which of the five layers each rock is the body of; loose earth lies in the first metres of any ground. */
const LAYER_OF: Record<string, number> = { granite: 1, slate: 2, basalt: 3 };
/** Out of the ground itself, where it is not lying about above it. */
function under(id: string, seeker?: Seeker): string | null {
  const earth = PLACEABLE.get(id);
  if (!earth) return null;
  const { tier } = MATTER[earth], layer = LAYERS[LAYER_OF[earth] ?? 0];
  return tier ? work("Mine", layer.name.replace(/^The /, "the "), false, tier, true, pickFor(tier), seeker) : `Dig under the grass in ${at("over")}`;
}

/** Every other way: made, dropped or won. */
function otherwise(id: string, here?: ZoneId): string | null {
  const made = RECIPES.find((r) => r.out === id);
  if (made) return made.station === "hand" ? "Make it from your bag" : `Make it at the ${STATION_NAMES[made.station].toLowerCase()}`;
  if (BASE_RECIPES.some((r) => r.out === id)) return "Make it at your homestead";
  const hunt = hunts(id, here)[0];
  if (hunt) return `Dropped by ${BEASTS[hunt.kind]?.name ?? hunt.kind}${hunt.night ? " at night" : ""} in ${at(hunt.zone)}`;
  const boss = earliest(Object.values(BOSSES).filter((b) => b.rewards.some(([i]) => i === id)));
  return boss ? `Won from ${boss.name.split(",")[0]}` : null;
}

export function materialHint(id: string, seeker?: Seeker): string | null {
  const shop = nearest(SHOPS.filter((s) => s.stock.some(([i]) => i === id)), seeker?.zone);
  const tool = NODE_DEFS.filter((n) => n.item === id && n.tier >= 2).map((n) => (n.kind === "wood" ? axeFor(n.tier) : pickFor(n.tier)))[0];
  // ore you cannot dig yet, but can buy: send them to the counter, not to a fight
  if (shop && needsItself(tool, id)) return `Sold at ${shop.name}`;
  const found = dug(id, seeker) ?? under(id, seeker) ?? otherwise(id, seeker?.zone);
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
