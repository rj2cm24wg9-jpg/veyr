import { ITEMS, RECIPES } from "../data/items.ts";
import { QUESTS, type QuestDef } from "../data/quests.ts";
import { CAP, CAP_ID } from "./cap-loop.ts";
import { PICK_BENCH } from "./copper-loop.ts";
import type { QuestBook, QuestCtx } from "./quests.ts";
import { starterBeat } from "./starter.ts";
import { pathLost } from "./lost-path.ts";
import { SWORD_FORGE, SWORD_ID } from "./sword-loop.ts";

/**
 * Hearthfen's noticeboard: the first ten minutes as one readable list (Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md,
 * stage B). Who is asking, what for, where to go, what it pays and what comes after. Nothing here is a new quest or a new
 * rule: every line is read from the quests the village already gives, so a change to a quest changes its notice.
 */
export type NoticeState = "done" | "now" | "open" | "later";
export type Notice = {
  id: string; title: string; giver: string; plea: string; state: NoticeState;
  /** the quest has been taken, so the objective line can follow it */
  taken: boolean; tracked: boolean;
  /** something has been done about it: work asked for and given, or a main-road step behind you */
  begun: boolean;
  steps: { text: string; where: string; progress: string; state: "done" | "now" | "next" }[];
  /** materials still to gather for the step in hand */
  needs: { id: string; name: string; have: number; n: number }[];
  pay: string;
  /** the Copper Sword, or a first piece of armour, is wanted before this is gone to */
  arm: "" | "sword" | "cap";
  /** what has to happen first, when the work is not open yet */
  gate: string;
};
/** What the board reads: the Journal's own entries, the level and the bag. */
export type BoardView = {
  journal: { id: string; done: boolean; tracked: boolean; stepN: number; progress: string }[];
  level: number;
  count: (item: string) => number;
  /** a single-player world */
  solo: boolean;
  /** armed, and with no armour yet to go under the sword (systems/cap-loop.ts) */
  bare?: boolean;
};

/** The order of the first ten minutes. `plea` is for quests whose giver has no written offer. */
const ORDER: { id: string; who: string; where: string; plea?: string; /** its giver only offers it in single-player worlds until shared realms host the Act I missions (systems/quests.ts) */ soloOnly?: true }[] = [
  { id: "q_bell", who: "Tanic", where: "Workshop lane, west of the bell", plea: "New faces, see me first. Nobody goes past the stakes without an edge." },
  { id: "q_wolves", who: "Sera", where: "By the north stakes" },
  { id: "q_mara", who: "Mara", where: "At her forge, east of the bell" }, // where the objective line goes next (systems/starter.ts)
  { id: "q_cookie", who: "Tanic", where: "North through the Giant Forest", plea: "There is a castle on the hill past the forest. Go armed, and go fed." },
  { id: "q_penn", who: "Old Penn", where: "By the hives, east of the road" }, // errands for whenever you pass
  { id: "q_bridge_timber", who: "Captain Bramble", where: "Walking the stakes: south gate, bell, east side", soloOnly: true },
];
export const FIRST_TEN = ORDER.map((o) => o.id);

const quest = (id: string) => QUESTS.find((q) => q.id === id)!;
const KNIFE = RECIPES.find((r) => r.id === "recipe_stone_knife")!, PICK = RECIPES.find((r) => r.id === "recipe_stone_pick")!;
const PICKS = Object.values(ITEMS).filter((i) => i.moveset.includes("pick")).map((i) => i.id);
const COPPER = quest("q_mara").steps[0];

function pay(q: QuestDef) {
  const { xp, crowns, items } = q.rewards;
  return [`${xp} XP`, `${crowns} crowns`, ...items.map(([id, n]) => (n > 1 ? `${n} × ${ITEMS[id].name}` : ITEMS[id].name))].join(" · ");
}

export function firstTen(view: BoardView): Notice[] {
  const book = new Map(view.journal.map((j) => [j.id, j]));
  const done = (id: string) => !!book.get(id)?.done;
  // the starter guidance itself says when the sword is wanted, so the board and the objective line cannot disagree
  const known: QuestBook = Object.fromEntries(view.journal.map((j) => [j.id, { s: j.stepN - 1, b: 0, done: j.done }]));
  // friends in a shared world can have carried the main road past the gate: going armed is still what comes first
  if (known.q_cookie && !known.q_cookie.done && pathLost(view.journal)) known.q_cookie = { ...known.q_cookie, s: 0 };
  const beat = starterBeat(known, { level: view.level, content: 1, zone: "over", count: view.count } as QuestCtx);
  const swordless = done("q_mara") && beat?.kind === "craft" ? beat : null;
  let led = false; // one notice leads: the first that can be worked on now
  return ORDER.filter((o) => !o.soloOnly || view.solo || book.has(o.id)).map(({ id, who, where, plea }) => {
    const q = quest(id), entry = book.get(id);
    const owed = q.requires.filter((r) => !done(r)).map((r) => ORDER.find((o) => o.id === r)?.who ?? quest(r).name);
    const gate = entry ? "" : owed.length ? `After ${owed.join(" and ")}'s work` : view.level < q.level ? `When you reach level ${q.level}` : "";
    let state: NoticeState = entry?.done ? "done" : gate ? "later" : "open";
    if (state === "open" && !led) { state = "now"; led = true; }
    const taken = !!entry && !entry.done;
    // the main road starts by itself; anything else begins with a word to its giver
    const ask = q.offer.length ? [{ text: `Speak to ${who}`, where }] : [];
    const at = entry?.done ? Infinity : entry ? ask.length + entry.stepN - 1 : 0;
    const steps: Notice["steps"] = [...ask, ...q.steps.map((s) => ({ text: s.text, where: s.sub }))].map((s, i) => ({
      ...s, progress: i === at && entry ? entry.progress : "", state: i < at ? "done" as const : i === at ? "now" as const : "next" as const,
    }));
    // Mara's copper sits in veins only a pick breaks: without one, making it comes before anything else
    const pickless = id === "q_mara" && !entry?.done && !gate && !PICKS.some((p) => view.count(p) > 0) && view.count(COPPER.item!) < COPPER.n!;
    // and Tanic says to go to the castle armed: that comes first there
    const make = pickless ? PICK : id === "q_cookie" && !gate && swordless ? RECIPES.find((r) => r.id === swordless.recipe)! : id === "q_cookie" && entry && !entry.done && view.bare ? CAP : null;
    if (make) {
      const now = Math.max(0, steps.findIndex((s) => s.state === "now"));
      steps[now].state = "next";
      steps.splice(now, 0, { text: `Make a ${ITEMS[make.out].name}`, where: make === PICK || make === CAP ? PICK_BENCH : SWORD_FORGE, progress: "", state: "now" });
    }
    const made = make ?? (id === "q_bell" && taken && entry.stepN === 2 ? KNIFE : null);
    const needs = (made?.inputs ?? []).map((i) => ({ id: i.id, name: ITEMS[i.id].name, n: i.n, have: Math.min(i.n, view.count(i.id)) }));
    return { id, title: q.name, giver: who, plea: plea ?? q.offer[0], state, taken, begun: taken && (q.offer.length > 0 || entry.stepN > 1), tracked: !!entry?.tracked && taken, steps, needs, pay: pay(q), gate, arm: id !== "q_cookie" || !make ? "" : make.out === SWORD_ID ? "sword" : make.out === CAP_ID ? "cap" : "" };
  });
}

/** How far through the list the player is, for the board's heading. */
export const boardTally = (notices: Notice[]) => ({ done: notices.filter((n) => n.state === "done").length, of: notices.length });
