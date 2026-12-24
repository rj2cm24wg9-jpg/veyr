import { BOSSES } from "../game/data/bosses.ts";
import { ITEMS, RECIPES } from "../game/data/items.ts";
import { QUESTS, QUEST_BY_ID, type QuestDef } from "../game/data/quests.ts";
import { STATIONS } from "../game/data/zones.ts";
import { nextWork, progressText, tracked, type QuestBook, type QuestCtx } from "../game/systems/quests.ts";
import { craftLines, starterBeat } from "../game/systems/starter.ts";
import type { CharacterJson } from "../net/realm.ts";

/**
 * How far a character has come, for the character list and the hero picker. Everything is read from the realm's own
 * record and worded by the game's own quest rules, so the list says what the objective line will say in the world.
 */
type Hero = Pick<CharacterJson, "level" | "items" | "flags"> & Partial<Pick<CharacterJson, "xp" | "xp_lo" | "xp_hi" | "crowns" | "quests" | "kill_counts" | "marks">>;
export type NextStep = { text: string; sub: string; pays: string };
export type Journey = {
  level: number;
  /** progress through the level, 0..1, with its two numbers; null at the cap or where the realm sends no experience */
  xp: { part: number; have: number; need: number } | null;
  crowns: number;
  done: string[];
  /** great foes beaten, in campaign order */
  foes: string[];
  next: NextStep | null;
};

/** campaign order (The Second Bell), short names */
const FOES: [string, string][] = [["cookie", "Cookie"], ["bram", "Bram"], ["boe", "Boe"], ["finlay", "Finlay"], ["grave_king", "The Grave King"], ["stevie", "Stevie"]];
const giver = (q: QuestDef) => q.giver[0].toUpperCase() + q.giver.slice(1);

export function pays(q: QuestDef): string {
  const { xp, crowns } = q.rewards;
  // Tanic lights the ember as his first errand ends
  return [`${xp} XP`, crowns ? `${crowns} crowns` : "", q.id === "q_bell" ? "the ember" : ""].filter(Boolean).join(" · ");
}

function nextStep(c: Hero, book: QuestBook): NextStep | null {
  const ctx: QuestCtx = {
    level: c.level, content: 2, zone: "over", x: 0, z: 0,
    count: (id) => c.items.reduce((n, i) => n + (i.def === id ? i.count : 0), 0),
    charFlag: (f) => !!c.flags[f],
    worldFlag: () => false,
    kills: (k) => c.kill_counts?.[k] ?? 0,
    boss: (id) => !!BOSSES[id] && !!c.marks?.k[`boss_${id}`],
  };
  const follow = (q: QuestDef): NextStep => {
    const st = book[q.id] ?? { s: 0, b: 0, done: false }, step = q.steps[Math.min(st.s, q.steps.length - 1)], n = progressText(step, st, ctx);
    return { text: step.text, sub: step.sub + (n ? ` · ${n}` : ""), pays: pays(q) };
  };
  const beat = starterBeat(book, ctx);
  if (beat?.kind === "talk") return { text: `Speak to ${giver(beat.quest)}`, sub: beat.quest.name, pays: pays(beat.quest) };
  if (beat?.kind === "craft") return { ...craftLines(beat, STATIONS.find((s) => s.kind === beat.station && s.zone === "over")?.name ?? "the bench"), pays: "" };
  const live = beat?.quest ?? tracked(book, ctx.content);
  if (live) return follow(live);
  const work = nextWork(book, ctx);
  if (!work) return null;
  if (work.kind === "auto") return { text: work.step.text, sub: work.step.sub, pays: pays(work.quest) };
  return work.kind === "talk" ? { text: `Speak to ${giver(work.quest)}`, sub: work.quest.name, pays: pays(work.quest) } : { text: `Reach level ${work.quest.level}`, sub: `${giver(work.quest)} will have work for you`, pays: "" };
}

export function journeyOf(c: Hero): Journey {
  const book = c.quests ?? {}, lo = c.xp_lo ?? 0, hi = c.xp_hi ?? 0, need = hi - lo, have = Math.max(0, (c.xp ?? 0) - lo);
  return {
    level: c.level,
    xp: need > 0 ? { part: Math.min(1, have / need), have, need } : null,
    crowns: c.crowns ?? 0,
    done: QUESTS.filter((q) => book[q.id]?.done).map((q) => q.id),
    foes: FOES.filter(([id]) => c.marks?.k[`boss_${id}`]).map(([, name]) => name),
    next: nextStep(c, book),
  };
}

/** Where every new character starts, for the hero picker. */
export const newJourney = () => journeyOf({ level: 1, items: [], flags: {} });

/** What a character has on, weapon first and then head to foot. */
const WORN = ["main", "off", "head", "chest", "hands", "legs", "feet", "trinket"];
export const gearOf = (c: Pick<Hero, "items">) => c.items
  .filter((i) => i.equipped && WORN.includes(ITEMS[i.def]?.slot))
  .sort((a, b) => WORN.indexOf(ITEMS[a.def].slot) - WORN.indexOf(ITEMS[b.def].slot))
  .map((i) => ({ item: i.def, name: ITEMS[i.def].name }));

/** What every new hero is given: the realm's vm_create_character, which a test holds this to. */
export const STARTS_WITH = [{ def: "arm_cloth", count: 1, equipped: true }];

/** What a hero carries, in plain words: what they wear, what they fight with, and what is in the bag. */
export type Carried = { icon: string; text: string };
export function carried(items: Pick<Hero["items"][number], "def" | "count" | "equipped">[]): Carried[] {
  const worn = gearOf({ items: items as Hero["items"] }), n = items.filter((i) => !i.equipped).reduce((n, i) => n + i.count, 0);
  const armed = worn.some((g) => ITEMS[g.item].slot === "main");
  return [
    ...worn.map((g) => ({ icon: g.item, text: g.name })),
    ...(armed ? [] : [{ icon: "wpn_fists", text: "Bare fists" }]),
    { icon: "", text: n ? `${n} in the bag` : "Empty bag" },
  ];
}

/** What the first session in Hearthfen puts in a new hero's hands, in the order the village asks for it (systems/starter.ts). Every hero is given the same. */
export type FirstGear = { item: string; name: string; how: string };
const FIRST_GEAR: { quest?: string; recipe?: string; how: string }[] = [
  { recipe: "recipe_stone_knife", how: "Tanic's errand" },
  { quest: "q_wolves", how: "Sera's wolves" },
  { recipe: "recipe_stone_pick", how: "To dig copper" },
  { recipe: "recipe_copper_sword", how: "Mara" },
];
export const firstGear = (): FirstGear[] => FIRST_GEAR.map(({ quest, recipe, how }) => {
  const made = RECIPES.find((r) => r.id === recipe), item = made?.out ?? QUEST_BY_ID[quest!].rewards.items[0][0];
  return { item, name: ITEMS[item].name, how: how + (made?.level ? `, level ${made.level}` : "") };
});

/** What a character had when they last set out. */
export type Mark = { level: number; xp: number; crowns: number; done: string[] };
export const markOf = (c: Hero): Mark => ({ level: c.level, xp: c.xp ?? 0, crowns: c.crowns ?? 0, done: journeyOf(c).done });

/** What the last visit to the world earned: levels, quests, experience, crowns. Losses are not news worth greeting anyone with. */
export function earned(was: Mark | null, now: Mark): string[] {
  if (!was) return [];
  const fresh = now.done.filter((id) => !was.done.includes(id));
  return [
    now.level > was.level ? `Reached level ${now.level}` : "",
    ...fresh.slice(0, 2).map((id) => `${QUEST_BY_ID[id].name} finished`),
    fresh.length > 2 ? `${fresh.length - 2} more quests finished` : "",
    now.xp > was.xp ? `+${(now.xp - was.xp).toLocaleString("en-GB")} XP` : "",
    now.crowns > was.crowns ? `+${now.crowns - was.crowns} crowns` : "",
  ].filter(Boolean);
}

/** Kept on this device only; the save is untouched. */
const key = (id: string) => `veyrmarch.setout.${id}`;
export function setOut(id: string, c: Hero) {
  try { localStorage.setItem(key(id), JSON.stringify(markOf(c))); } catch { /* private mode: nothing to greet them with */ }
}
export function lastSetOut(id: string): Mark | null {
  try {
    const m = JSON.parse(localStorage.getItem(key(id)) ?? "null") as Mark | null;
    return m && Array.isArray(m.done) && [m.level, m.xp, m.crowns].every(Number.isFinite) ? m : null;
  } catch {
    return null;
  }
}
export function forget(id: string) {
  try { localStorage.removeItem(key(id)); } catch { /* nothing was kept */ }
}

/** One hero before or after, round the end of the list and back to its start. */
export const stepTo = (at: number, by: number, of: number) => (of ? (at + by + of) % of : 0);
