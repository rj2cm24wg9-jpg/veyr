import { ITEMS, RECIPES } from "../data/items.ts";
import { EDGE_ITEMS, QUESTS, type QuestDef } from "../data/quests.ts";
import { canStart, isActive, isDone, type QuestBook, type QuestCtx } from "./quests.ts";

/**
 * The first twenty minutes (Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md, stages B and C).
 * Tanic's first task is a Stone Knife, so the objective names what it takes and marks the nearest of it. Once he has
 * seen the knife, the main road's next quest points straight at Cookie's Castle, which a new
 * character with a flint knife is not ready for. Until they are, the objective walks them through what Hearthfen
 * already offers, one thing at a time and in this order: Sera's wolves (the first fight), a Stone Pick at the bench,
 * Mara's copper, and a Copper Sword at her forge. Nothing here is a new quest or a new rule: it only chooses which
 * existing work the objective line shows. The castle road is never shut; walking off toward it ends the guidance.
 */
export type StarterBeat =
  /** go and speak to a villager who has work */
  | { id: "sera" | "mara"; kind: "talk"; npc: string; quest: QuestDef }
  /** follow this live quest's current step */
  | { id: "wolves" | "copper"; kind: "quest"; quest: QuestDef }
  /** make something at a station; `need` lists what is still missing */
  | { id: "knife" | "pick" | "sword"; kind: "craft"; recipe: string; station: string; item: string; need: { id: string; have: number; n: number }[] };

/** Past this level the guidance stops: the player has found their own way. */
export const STARTER_LEVEL_CAP = 5;

const quest = (id: string) => QUESTS.find((q) => q.id === id)!;
const recipe = (id: string) => RECIPES.find((r) => r.id === id)!;
const KNIFE = recipe("recipe_stone_knife"), SWORD = recipe("recipe_copper_sword"), PICK = recipe("recipe_stone_pick");
const PICKS = Object.values(ITEMS).filter((i) => i.kind === "weapon" && i.moveset.includes("pick")).map((i) => i.id);
/** anything that hits at least as hard as the Copper Sword and is not a pick */
const BETTER_EDGES = Object.values(ITEMS)
  .filter((i) => i.kind === "weapon" && !i.moveset.includes("pick") && i.damage >= ITEMS.wpn_copper_sword.damage).map((i) => i.id);

const craft = (id: "knife" | "pick" | "sword", r: typeof SWORD, ctx: QuestCtx): StarterBeat => ({
  id, kind: "craft", recipe: r.id, station: r.station, item: r.out,
  need: r.inputs.map((i) => ({ id: i.id, have: Math.min(i.n, ctx.count(i.id)), n: i.n })),
});

/** One side quest of the flow: speak to its giver, then follow it; null once it is done or cannot be had here. */
function work(book: QuestBook, ctx: QuestCtx, id: string, talk: "sera" | "mara", follow: "wolves" | "copper"): StarterBeat | null {
  const q = quest(id);
  if (isDone(book, id)) return null;
  if (isActive(book, id)) return { id: follow, kind: "quest", quest: q };
  return canStart(book, q, ctx.level, ctx.content) ? { id: talk, kind: "talk", npc: q.giver, quest: q } : null;
}

/**
 * The beat the objective should show now, or null when the starter flow has nothing to say (before Tanic has
 * asked for a knife, while he waits to see it, once the castle is found, away from Hearthfen's land, or when everything on the list is done).
 */
export function starterBeat(book: QuestBook, ctx: QuestCtx): StarterBeat | null {
  // Tanic has asked for an edge and there is none in the bag: a Stone Knife, made by hand anywhere
  if (isActive(book, "q_bell") && book.q_bell.s === 1 && ctx.zone === "over" && !EDGE_ITEMS.some((id) => ctx.count(id) > 0)) return craft("knife", KNIFE, ctx);
  if (!isDone(book, "q_bell") || ctx.zone !== "over" || ctx.level >= STARTER_LEVEL_CAP) return null;
  const cookie = book.q_cookie;
  if (cookie && (cookie.done || cookie.s > 0)) return null;
  if (BETTER_EDGES.some((id) => ctx.count(id) > 0)) return null; // already armed: the castle is fair game

  const wolves = work(book, ctx, "q_wolves", "sera", "wolves");
  if (wolves) return wolves;

  if (!isDone(book, "q_mara")) {
    const mara = work(book, ctx, "q_mara", "mara", "copper");
    // copper sits in creek veins that only a pick breaks: make one before the errand can be run
    if (mara && !PICKS.some((id) => ctx.count(id) > 0) && ctx.count("mat_copper") < (quest("q_mara").steps[0].n ?? 1)) return craft("pick", PICK, ctx);
    if (mara) return mara;
  }
  // the forge will not take the order below the recipe's level: say nothing rather than point at a shut door
  if (ctx.level < (SWORD.level ?? 1)) return null;
  if (!PICKS.some((id) => ctx.count(id) > 0) && ctx.count("mat_copper") < SWORD.inputs.find((i) => i.id === "mat_copper")!.n) return craft("pick", PICK, ctx);
  return craft("sword", SWORD, ctx);
}

/** The objective's two lines for a craft beat. */
export function craftLines(beat: Extract<StarterBeat, { kind: "craft" }>, stationName: string): { text: string; sub: string } {
  const missing = beat.need.filter((n) => n.have < n.n);
  // the first craft keeps what is already in the bag on the list, so a new player sees it ticked off
  const list = (beat.id === "knife" ? beat.need : missing).map((n) => `${ITEMS[n.id].name} ${n.have}/${n.n}`).join(" · ");
  const name = ITEMS[beat.item].name;
  return missing.length
    ? { text: `Gather for a ${name}`, sub: list }
    : { text: `Make a ${name}`, sub: beat.station === "hand" ? "Open your bag and choose Craft. No bench needed." : `${stationName} · you have everything` };
}

export type Need = { name: string; have: number; n: number };

/** The counted materials in an objective's second line ("Flint 1/2 · Wood 0/1"), or null when it is ordinary words. */
export function craftNeeds(sub: string): Need[] | null {
  const parts = sub.split(" · ").map((p) => /^(\D+) (\d+)\/(\d+)$/.exec(p));
  return parts.every((m) => m !== null) ? parts.map((m) => ({ name: m[1], have: Number(m[2]), n: Number(m[3]) })) : null;
}

/** Where an objective stands among the opening steps, from waking to showing Tanic the knife; null for anything later. */
export const FIRST_STEPS = 4;
export function firstStep(text: string, sub: string): number | null {
  const [meet, , show] = quest("q_bell").steps, name = ITEMS[KNIFE.out].name;
  if (text === meet.text && sub === meet.sub) return 1;
  if (text === `Gather for a ${name}`) return 2;
  if (text === `Make a ${name}`) return 3;
  return text === show.text && sub === show.sub ? 4 : null;
}
