/**
 * Where a missing crafting material comes from, in one line, read from the same tables the game spawns,
 * drops and sells from. Gathering first, then mining seams, making it, hunting, bosses and shops.
 */
import { BOSSES } from "../game/data/bosses.ts";
import { BEASTS } from "../game/data/codex.ts";
import { BASE_RECIPES, ITEMS, RECIPES } from "../game/data/items.ts";
import { ORES, pickFor, SEAMS } from "../game/data/mining.ts";
import { MOB_XP } from "../game/data/progression.ts";
import { QUESTS } from "../game/data/quests.ts";
import { NIGHT_SLOTS } from "../game/data/night.ts";
import { LAYERS, MATTER, PLACEABLE } from "../game/data/strata.ts";
import { SHOPS } from "../game/data/shops.ts";
import { MOB_LOOT, MOB_SPAWNS, NODE_DEFS } from "../game/data/world.ts";
import { STATION_NAMES, ZONES, type ZoneId, STATIONS, type Station } from "../game/data/zones.ts";

const order = Object.keys(ZONES);
// short enough for one line on a phone: "Hearthfen & the Giant Forest" is Hearthfen
const at = (z: ZoneId) => ZONES[z].name.split(" & ")[0].replace(/^The /, "the ");
const earliest = <T extends { zone: ZoneId }>(list: readonly T[]) => [...list].sort((a, b) => order.indexOf(a.zone) - order.indexOf(b.zone))[0];

// the lands that are shut until something is done, and who is already on the far side of each gate
const GATES: Partial<Record<ZoneId, { note: string; inside: readonly ZoneId[] }>> = {
  kingdom: { note: "past the Green Gate", inside: ["kingdom", "hunt", "kennel", "mine", "burger", "mire", "keep", "waste", "citadel"] },
  mire: { note: "past the causeway", inside: ["mire", "keep", "waste", "citadel"] },
  waste: { note: "beyond Finlay", inside: ["waste", "citadel"] },
};
/** A land's name, and the gate still between the player and it. */
const land = (z: ZoneId, here?: ZoneId) => (here && GATES[z] && !GATES[z]!.inside.includes(here) ? `${at(z)} ${GATES[z]!.note}` : at(z));

/** The first axe that bites this tier, one you can make or buy ahead of a soulbound reward. */
const axeFor = (tier: number) => Object.values(ITEMS).filter((d) => d.moveset.includes("axe") && d.kind === "weapon" && d.tier >= tier)
  .sort((a, b) => Number(a.soulbound) - Number(b.soulbound) || a.tier - b.tier || a.name.localeCompare(b.name))[0]?.name;

const withTool = (tool: string | null | undefined) => (tool ? ` with ${/^[AEIOU]/.test(tool) ? "an" : "a"} ${tool}` : "");
/** A tool made from the very material: no way to get the first of it. */
const needsItself = (tool: string | null | undefined, id: string) => !!tool && RECIPES.some((r) => ITEMS[r.out]?.name === tool && r.inputs.some((i) => i.id === id));

/** The first pick that breaks this ore and is not made of it. A pick won from a boss counts: it is how the first emberite is dug. */
const seamPick = (tier: number, id: string) => {
  const usual = pickFor(tier);
  if (!needsItself(usual, id)) return usual;
  return Object.values(ITEMS).filter((d) => d.moveset.includes("pick") && d.tier >= tier && !needsItself(d.name, id)).sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name))[0]?.name ?? null;
};

/** Where the player stands and what they carry, when the screen knows. */
export type Seeker = { zone: ZoneId; items: readonly { id: string; equipped: boolean; count?: number }[]; crowns?: number };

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
    const recipe = RECIPES.find((r) => ITEMS[r.out]?.name === tool);
    const a = `${/^[AEIOU]/.test(tool) ? "an" : "a"} ${tool}`;
    const then = `${verb.toLowerCase()} in ${land}`;
    // a tool built round a boss's trophy: say there is a fight first, and what else goes into it
    const won = (id: string) => (id.startsWith("mat_") ? Object.values(BOSSES).find((b) => b.rewards.some(([r]) => r === id)) : undefined);
    const trophy = recipe?.inputs.find((i) => won(i.id));
    if (recipe && trophy) {
      const boss = won(trophy.id)!;
      const part = (i: { id: string; n: number }) => (won(i.id) ? ITEMS[i.id].name : `${i.n} ${ITEMS[i.id].name.replace(/ Ingot$/, "")}`);
      // a shut land is named by what shuts it: that is the part the player has to act on
      const gate = / (past|beyond) .+$/.exec(land)?.[0];
      const dig = gate ? `${verb.toLowerCase()}${gate}` : then;
      if (seeker.items.some((i) => i.id === trophy.id)) return `Make ${a} (${recipe.inputs.map(part).join(", ")}), ${dig}`;
      return `Beat ${boss.name.split(",")[0]}, make ${a} (+${recipe.inputs.filter((i) => i !== trophy).map(part).join(", ")}), ${dig}`;
    }
    return `First ${recipe ? "make" : "get"} ${a}, then ${then}`;
  }
  return seam && !owned.equipped ? `Equip your ${owned.name}, then ${verb.toLowerCase()} in ${land}` : `${verb} in ${land} with your ${owned.name}`;
}

/** Mined or gathered, or null when there is nowhere to, or the tool that does it is made of this. */
function dug(id: string, seeker?: Seeker): string | null {
  const nodes = NODE_DEFS.filter((n) => n.item === id);
  const node = nearest(nodes.filter((n) => !n.seal), seeker?.zone) ?? nearest(nodes, seeker?.zone);
  if (node) {
    if (node.tier < 2) return `Gather in ${at(node.zone)}`;
    if (node.kind === "wood") {
      const tool = axeFor(node.tier);
      return needsItself(tool, id) ? null : work("Chop", land(node.zone, seeker?.zone), true, node.tier, false, tool, seeker);
    }
    // same rule as a seam: a pick made of this ore is not a way to get the first of it
    const tool = seamPick(node.tier, id);
    if (!tool) return null;
    return work("Mine", land(node.zone, seeker?.zone), false, node.tier, false, tool, seeker);
  }
  const ores = Object.entries(ORES).filter(([, o]) => o.item === id).map(([k]) => k);
  const seam = nearest(SEAMS.filter((s) => ores.includes(s.ore)), seeker?.zone);
  if (!seam) return null;
  const tool = seamPick(ORES[seam.ore].tier, id);
  if (!tool) return null;
  const line = work("Mine", land(seam.zone, seeker?.zone), false, ORES[seam.ore].tier, true, tool, seeker);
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
/** A creature with no page in the bestiary goes by its own name: cave_spider is Cave Spider. */
const named = (kind: string) => kind.replace(/(^|_)([a-z])/g, (_, gap, c) => (gap ? " " : "") + c.toUpperCase());

/** Every other way: made, dropped or won. */
function otherwise(id: string, here?: ZoneId): string | null {
  const made = RECIPES.find((r) => r.out === id);
  if (made) return made.station === "hand" ? "Make it from your bag" : `Make it at the ${STATION_NAMES[made.station].toLowerCase()}`;
  if (BASE_RECIPES.some((r) => r.out === id)) return "Make it at your homestead";
  const hunt = hunts(id, here)[0];
  if (hunt) return `Dropped by ${BEASTS[hunt.kind]?.name ?? named(hunt.kind)}${hunt.night ? " at night" : ""} in ${land(hunt.zone, here)}`;
  const boss = earliest(Object.values(BOSSES).filter((b) => b.rewards.some(([i]) => i === id)));
  return boss ? `Won from ${boss.name.split(",")[0]} in ${at(boss.zone)}` : null;
}

/** A counter's line when buying is the way: what one costs, against the purse. */
function sold(shop: (typeof SHOPS)[number], id: string, crowns?: number, here?: ZoneId) {
  // Harrenvale is shut behind the Green Gate, and a player still in Hearthfen may not know where the counter is
  const where = here === "over" && shop.zone === "kingdom" ? `${shop.name} past the Green Gate` : shop.name;
  if (crowns === undefined) return `Sold at ${where}`;
  const price = shop.stock.find(([i]) => i === id)?.[1] ?? ITEMS[id]?.value ?? 1;
  return `Sold at ${where}, ${price} crowns each. You have ${crowns}`;
}

export function materialHint(id: string, seeker?: Seeker): string | null {
  const shop = nearest(SHOPS.filter((s) => s.stock.some(([i]) => i === id)), seeker?.zone);
  const tool = NODE_DEFS.filter((n) => n.item === id && n.tier >= 2).map((n) => (n.kind === "wood" ? axeFor(n.tier) : pickFor(n.tier)))[0];
  // ore you cannot dig yet, but can buy: send them to the counter, not to a fight
  if (shop && needsItself(tool, id)) return sold(shop, id, seeker?.crowns, seeker?.zone);
  // a material that is both forged and sold: what goes into it and what it costs to skip that
  const forged = id.startsWith("mat_") ? RECIPES.find((r) => r.out === id && r.station !== "hand") : undefined;
  if (shop && forged) {
    const from = forged.inputs.map((i) => `${i.n} ${ITEMS[i.id].name}`).join(" + ");
    const far = (forged.level ?? 1) >= 5 ? ` level ${forged.level}` : "";
    const buy = sold(shop, id, seeker?.crowns, seeker?.zone).replace(/^Sold at/, "buy at");
    return `Forge (${from}${far && `,${far}`}) or ${buy.replace(" each", "").replace(/\. You have .*$/, "")}`;
  }
  const found = dug(id, seeker) ?? under(id, seeker) ?? otherwise(id, seeker?.zone);
  if (!shop) return found;
  if (!found) return sold(shop, id, seeker?.crowns, seeker?.zone);
  // coin in hand and the counter in this land: buying beats going after an animal for it
  const price = shop.stock.find(([i]) => i === id)?.[1] ?? ITEMS[id]?.value ?? 1;
  if (found.startsWith("Dropped by") && shop.zone === seeker?.zone && (seeker?.crowns ?? 0) >= price) return sold(shop, id, seeker?.crowns, seeker?.zone);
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

const toolKind = (id: string) => (!ITEMS[id] ? null : ITEMS[id].moveset.includes("pick") ? "pick" : ITEMS[id].family === "axe" ? "axe" : null);
const aan = (name: string) => (/[^s]s$/.test(name) ? name : `${/^[AEIOU]/.test(name) ? "an" : "a"} ${name}`);

/**
 * The step after a tool you carry: what the next better one of its kind still wants, or where to make it.
 * `made` is the tool or armour on screen; null when it is not yours, or you already carry a better one.
 * Armour climbs within its slot: helm to helm, shield to shield.
 * `locked` is the crafting list's level lock on that next recipe.
 */
export function nextStep(made: string, seeker: Seeker, locked: (recipe: string) => string | null = () => null): string | null {
  const rung = (id: string) => { const d = ITEMS[id]; return d?.kind === "armour" ? d.slot : toolKind(id); };
  const kind = rung(made);
  if (!kind || !seeker.items.some((i) => i.id === made)) return null;
  const tier = ITEMS[made].tier;
  if (seeker.items.some((i) => rung(i.id) === kind && ITEMS[i.id].tier > tier)) return null;
  // the soulbound ones are boss rewards, not the next step up
  const next = RECIPES.filter((r) => rung(r.out) === kind && ITEMS[r.out].tier > tier && !ITEMS[r.out].soulbound)
    .sort((a, b) => ITEMS[a.out].tier - ITEMS[b.out].tier || (a.level ?? 1) - (b.level ?? 1))[0];
  if (!next) return null;
  const held = (id: string) => seeker.items.reduce((n, i) => n + (i.id === id ? i.count ?? 1 : 0), 0);
  const missing = next.inputs.find((i) => held(i.id) < i.n);
  // a far rung: say its level before anyone goes shopping for it
  const far = (next.level ?? 1) > 1 ? ` at level ${next.level}` : "";
  if (missing) {
    const hint = materialHint(missing.id, seeker) ?? "keep looking";
    return `Next, ${aan(next.name)}${far}: ${ITEMS[missing.id].name} ${held(missing.id)}/${missing.n}. ${hint}`;
  }
  const lock = locked(next.id);
  return `Next: craft ${aan(next.name)} at ${stationHint(next.station, seeker.zone) ?? "your bag"}${lock ? `, ${lock}` : ""}`;
}

/** How far off a level lock is. Experience comes from fights and tasks, never from gathering. */
export function levelHint(need: number, at: { level: number; xp: number; xpHi: number }): string {
  const short = at.xpHi - at.xp;
  return need === at.level + 1 && short > 0 ? `at level ${need}: ${short} XP more from fights or tasks` : `at level ${need}: fights and tasks give XP`;
}

/** The name a level line calls an errand's giver by. */
const NPCS_BY_ERRAND: Record<string, string> = { penn: "Old Penn" };

const landName = at;

/** The creature to fight for experience: the commonest that stands about by day here, else in Hearthfen. */
function prey(zone: ZoneId) {
  const count = new Map<string, number>();
  const pick = (land: ZoneId) => {
    for (const [, kind, , , z] of MOB_SPAWNS) if (z === land && (MOB_XP[kind] ?? 0) > 0) count.set(kind, (count.get(kind) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1] || MOB_XP[a[0]] - MOB_XP[b[0]])[0]?.[0];
  };
  const here = pick(zone);
  return here ? { kind: here, zone } : { kind: pick("over")!, zone: "over" as ZoneId };
}

/**
 * A level lock as progress. Only the very next level has a number to fill; further off, say what gives it.
 * `task` is the objective the HUD is showing.
 */
export function levelProgress(need: number, at: { level: number; xp: number; xpLo: number; xpHi: number; zone: ZoneId; items?: readonly { id: string; count?: number }[] }, task = "") {
  const of = at.xpHi - at.xpLo, have = Math.max(0, at.xp - at.xpLo);
  if (need !== at.level + 1 || of <= 0 || have >= of) return { bar: `Locked until level ${need}. You are level ${at.level}`, part: null, earn: "Fights and tasks give XP" };
  const { kind, zone } = prey(at.zone);
  const fights = Math.ceil((of - have) / MOB_XP[kind]);
  const name = BEASTS[kind]?.name ?? kind;
  // what finishing the quest behind the objective line pays
  const pays = QUESTS.find((q) => q.steps.some((st) => st.text === task))?.rewards.xp;
  // a tool is no match for a wolf: whoever carries nothing else is told to arm themselves
  const armed = !at.items || at.items.some((i) => ITEMS[i.id]?.kind === "weapon" && !toolKind(i.id));
  const hunt = `${fights} ${name} fight${fights === 1 ? "" : "s"}${zone === at.zone ? "" : ` in ${landName(zone)}`}${armed ? "" : " once armed"}`;
  // an errand anyone may take, that only asks for something gathered: experience with no fight in it
  const errand = QUESTS.find((q) => q.level <= at.level && !q.requires.length && q.steps.length === 1 && q.steps[0].k === "give" && q.rewards.xp > 0);
  const ask = errand?.steps[0];
  let safe = "";
  if (errand && ask?.k === "give" && ask.item && ask.n) {
    const who = NPCS_BY_ERRAND[errand.giver] ?? errand.giver;
    const held = at.items?.filter((i) => i.id === ask.item).reduce((n, i) => n + (i.count ?? 1), 0) ?? 0;
    safe = `give ${who} ${ask.n} ${ITEMS[ask.item].name.toLowerCase()} (${Math.min(held, ask.n)}/${ask.n}) for ${errand.rewards.xp} XP, once`;
  }
  // once the errand alone covers what is left, nothing else needs saying
  const ways = safe && errand!.rewards.xp >= of - have ? safe : [task && `${task}${pays ? ` (task, ${pays} XP)` : " (task)"}`, safe || hunt].filter(Boolean).join(", or ");
  return {
    bar: `Level ${need}: ${have}/${of} XP from tasks or fights`,
    part: have / of,
    earn: `Earn it: ${ways}`,
  };
}

/** The card's word for gear already carried, so a made pick does not read as something still missing. */
export function ownedNote(out: string, items: Seeker["items"]): string | null {
  const kind = ITEMS[out]?.kind;
  if (kind !== "weapon" && kind !== "armour") return null;
  const mine = items.filter((i) => i.id === out);
  if (!mine.length) return null;
  if (!mine.some((i) => i.equipped)) return "Yours: in your bag";
  return kind === "armour" ? "Yours: you are wearing it" : "Yours: in your hand";
}
