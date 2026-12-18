import { QUESTS, QUEST_BY_ID, type QuestDef, type QuestStep } from "../data/quests.ts";
import { ZONES, type ZoneId } from "../data/zones.ts";
import { BOSSES } from "../data/bosses.ts";
import { WORLD_FLAGS } from "../data/world.ts";
import type { Backend } from "../../net/backend.ts";

/**
 * The client's view of quests: which step you are on, whether it looks done from here, and what
 * to show. The server decides; this only knows when it is worth asking (vm_quest 'step').
 */

export type QuestState = { s: number; b: number; done: boolean };
export type QuestBook = Record<string, QuestState>;

/** What the client can see of the world when judging a step. */
export type QuestCtx = {
  level: number;
  content: number;
  zone: ZoneId;
  x: number;
  z: number;
  count: (item: string) => number;
  charFlag: (f: string) => boolean;
  worldFlag: (f: string) => boolean;
  kills: (kind: string) => number;
  /** paid for this boss in this world (its flag is set and the reward came) */
  boss: (id: string) => boolean;
  act1Missions?: boolean;
  hostedQuestIds?: ReadonlySet<string>;
};

const ACT1_MISSIONS = new Set(["q_first_hearth", "q_stilt_camp", "q_bridge_timber"]);
const harrenvaleCommissions = new Set(["q_wenna_road", "q_odo_board", "q_holt_rivets", "q_voss_lamps"]);

function questAvailable(id: string, hostedQuestIds?: ReadonlySet<string>): boolean {
  return !hostedQuestIds || !harrenvaleCommissions.has(id) || hostedQuestIds.has(id);
}
/** Act I missions need a realm that has them (GP-missions-act1); Harrenvale commissions need one that hosts them (GP-missions-kingdom). */
const canOffer = (q: QuestDef, ctx: QuestCtx) => (!!ctx.act1Missions || !ACT1_MISSIONS.has(q.id)) && questAvailable(q.id, ctx.hostedQuestIds);

export async function hostedQuestCatalogue(
  kind: Backend["kind"],
  call: (fn: string, args: Record<string, unknown>) => Promise<unknown>,
): Promise<ReadonlySet<string> | undefined> {
  if (kind !== "supabase") return undefined;
  const results = await Promise.all([...harrenvaleCommissions].map(async (id) => {
    try {
      // vm_quest resolves the row before rejecting a null action; neither outcome changes quest state.
      await call("vm_quest", { p_quest: id, p_op: null });
    } catch (error) {
      if ((error as Error)?.message === "Unknown quest action") return id;
    }
    return null;
  }));
  return new Set(results.filter((id) => id !== null));
}

export const isActive = (book: QuestBook, id: string) => !!book[id] && !book[id].done;
export const isDone = (book: QuestBook, id: string) => !!book[id]?.done;

export function stepOf(book: QuestBook, q: QuestDef): QuestStep | null {
  const st = book[q.id];
  if (!st || st.done) return null;
  return q.steps[st.s] ?? null;
}

export const questOpen = (q: QuestDef, content: number) => !q.chapter || content >= q.chapter;

/** The main road is walked to its end for this content: every main quest it opens is done. */
export const roadDone = (book: QuestBook, content = 2) => QUESTS.every((q) => !q.main || !questOpen(q, content) || isDone(book, q.id));

/** Bosses no quest sends the player to (Bram in the Giant Forest, Stevie in Burger Land), in the order BOSSES lists them. */
export const OPTIONAL_BOSSES: readonly string[] = Object.keys(BOSSES).filter((id) => !QUESTS.some((q) => q.steps.some((st) => st.k === "boss" && st.boss === id)));

export function canStart(book: QuestBook, q: QuestDef, level: number, content = 2) {
  // an excluded quest that is taken or finished closes this branch (Ashenhollow's choice)
  const excluded = (q.excludes ?? []).some((id) => !!book[id]);
  return !excluded && questOpen(q, content) && !book[q.id] && q.requires.every((r) => isDone(book, r)) && (q.main || level >= q.level);
}

/** The main road never refuses for level (CP-08); below the advised level the offer carries this line. */
export function levelWarning(q: QuestDef, level: number): string | null {
  return q.main && level < q.level ? `The road ahead is dangerous. You are level ${level}; level ${q.level} is advised.` : null;
}

const anyCount = (ctx: QuestCtx, item: string) => item.split("|").reduce((n, id) => Math.max(n, ctx.count(id)), 0);

/** True when a step looks satisfied from here (talk and give steps are judged at the NPC). */
export function looksDone(step: QuestStep, st: QuestState, ctx: QuestCtx): boolean {
  switch (step.k) {
    case "talk":
    case "give":
      return false;
    case "cflag":
      return ctx.charFlag(step.flag!);
    case "have":
      return anyCount(ctx, step.item!) >= (step.n ?? 1);
    case "kill":
      return ctx.kills(step.kind!) - st.b >= (step.n ?? 1);
    case "reach":
      if (ctx.zone !== step.zone) return false;
      if (step.x === undefined || step.z === undefined) return true;
      return Math.hypot(ctx.x - (ZONES[step.zone!].ox + step.x), ctx.z - step.z) < (step.r ?? 10);
    case "flag":
      return ctx.worldFlag(step.flag!);
    case "boss":
      return ctx.boss(step.boss!);
    case "level":
      return ctx.level >= (step.n ?? 1);
  }
}

/** A later state-based step already holds (a veteran is not sent back): the server accepts it too. */
export function aheadDone(q: QuestDef, st: QuestState, ctx: QuestCtx): boolean {
  for (let i = st.s + 1; i < q.steps.length; i++) {
    const s = q.steps[i];
    if ((s.k === "flag" || s.k === "boss" || s.k === "cflag" || s.k === "level") && looksDone(s, st, ctx)) return true;
  }
  return false;
}

/** Quests worth asking the server to advance right now. */
export function readyToStep(book: QuestBook, ctx: QuestCtx): string[] {
  const out: string[] = [];
  for (const q of QUESTS) {
    const st = book[q.id];
    if (!st || st.done || !questOpen(q, ctx.content)) continue;
    const step = q.steps[st.s];
    if (step && (looksDone(step, st, ctx) || aheadDone(q, st, ctx))) out.push(q.id);
  }
  return out;
}

/** Main-road quests with nothing to say start by themselves once the road before is walked. */
export function autoStarts(book: QuestBook, level: number, content = 2): string[] {
  return QUESTS.filter((q) => q.main && q.offer.length === 0 && canStart(book, q, level, content)).map((q) => q.id);
}

const commissionAfterDelivery: Readonly<Record<string, string | undefined>> = {
  q_coal: "q_holt_rivets",
  q_stew: "q_odo_board",
  q_hides: "q_holt_rivets",
};

/** What an NPC has for you: a quest to offer, a step that is about them, or nothing. */
export function npcBusiness(book: QuestBook, npc: string, level: number, ctx: QuestCtx):
  | { kind: "offer"; quest: QuestDef }
  | { kind: "step"; quest: QuestDef; step: QuestStep; ready: boolean }
  | null {
  let waiting: { kind: "step"; quest: QuestDef; step: QuestStep; ready: boolean } | undefined;
  for (const q of QUESTS) {
    const st = book[q.id];
    if (!st || st.done || !questOpen(q, ctx.content)) continue;
    const step = q.steps[st.s];
    if (!step || step.npc !== npc || (step.k !== "talk" && step.k !== "give")) continue;
    const ready = step.k === "talk" || anyCount(ctx, step.item!) >= (step.n ?? 1);
    const business = { kind: "step" as const, quest: q, step, ready };
    if (waiting) {
      if (ready && q.id === commissionAfterDelivery[waiting.quest.id]) return business;
    } else if (!ready && commissionAfterDelivery[q.id]) {
      waiting = business;
    } else {
      return business;
    }
  }
  for (const q of QUESTS) {
    if (waiting && q.id !== commissionAfterDelivery[waiting.quest.id]) continue;
    if (q.giver === npc && q.offer.length && canOffer(q, ctx) && canStart(book, q, level, ctx.content)) return { kind: "offer", quest: q };
  }
  return waiting ?? null;
}

/**
 * A quest that opens by sending the player to its own giver ("go there", then "find them and talk"): the
 * index of that talk step, when every step before it is a "reach" the given zone already answers. The giver
 * is standing in front of the player when the quest is taken, so the talk carries straight on instead of
 * asking them to find someone they are speaking to. Null for every other quest.
 */
export function carriesOn(q: QuestDef, giverZone: string | null): number | null {
  for (let i = 0; i < q.steps.length; i++) {
    const step = q.steps[i];
    if (step.k === "talk") return i > 0 && step.npc === q.giver ? i : null;
    if (step.k !== "reach" || !giverZone || step.zone !== giverZone || step.x !== undefined) return null;
  }
  return null;
}

/** The quest the player chose to follow in the Journal, while it is still live and open; otherwise null. */
export function followed(book: QuestBook, content: number, follow: string | null): QuestDef | null {
  const q = follow ? QUEST_BY_ID[follow] : undefined;
  return q && questOpen(q, content) && isActive(book, q.id) ? q : null;
}

/** The quest the HUD follows: the player's own choice while it is live, else the first live main quest, else the first live side quest. */
export function tracked(book: QuestBook, content = 2, follow: string | null = null): QuestDef | null {
  const own = followed(book, content, follow);
  if (own) return own;
  for (const q of QUESTS) if (q.main && questOpen(q, content) && isActive(book, q.id)) return q;
  for (const q of QUESTS) if (questOpen(q, content) && isActive(book, q.id)) return q;
  return null;
}

/**
 * What to do when no quest is live: the main road's next quest that starts by itself (its
 * first step still open), else a quest giver worth seeing now, else the level the next one
 * needs.
 */
export type NextWork =
  | { kind: "auto"; quest: QuestDef; step: QuestStep }
  | { kind: "talk"; quest: QuestDef }
  | { kind: "level"; quest: QuestDef };

export function nextWork(book: QuestBook, ctx: QuestCtx, giverZone: (npc: string) => ZoneId | null = () => null): NextWork | null {
  const open = QUESTS.filter((q) => questOpen(q, ctx.content) && !book[q.id] && canOffer(q, ctx) && q.requires.every((r) => isDone(book, r)));
  if (!open.length) return null;
  const here = (q: QuestDef) => giverZone(q.giver) === ctx.zone;
  // work you can take now: the main road first, then whoever is nearby; otherwise the lowest level away
  const rank = (q: QuestDef) =>
    ctx.level >= q.level ? [0, Number(!q.main), Number(!here(q)), q.level] : q.main ? [1, 0, Number(!here(q)), q.level] : [2, q.level, 0, Number(!here(q))];
  const sorted = open
    .map((q, i) => ({ q, r: [...rank(q), i] }))
    .sort((a, b) => {
      for (let k = 0; k < a.r.length; k++) if (a.r[k] !== b.r[k]) return a.r[k] - b.r[k];
      return 0;
    });
  const q = sorted[0].q;
  if (!q.main && ctx.level < q.level) return { kind: "level", quest: q };
  if (q.main && q.offer.length === 0) {
    const fresh: QuestState = { s: 0, b: 0, done: false };
    const step = q.steps.find((s) => !looksDone(s, fresh, ctx)) ?? q.steps[q.steps.length - 1];
    return { kind: "auto", quest: q, step };
  }
  return { kind: "talk", quest: q };
}

export type JournalEntry = { id: string; name: string; main: boolean; /** the objective line follows this one */ tracked: boolean; /** a party mission */ shared: boolean; done: boolean; step: string; sub: string; progress: string; stepN: number; steps: number };

export function journal(book: QuestBook, ctx: QuestCtx, follow: string | null = null): JournalEntry[] {
  const out: JournalEntry[] = [];
  const on = tracked(book, ctx.content, follow)?.id;
  for (const q of QUESTS) {
    const st = book[q.id];
    if (!st || (!st.done && !questOpen(q, ctx.content))) continue;
    const step = q.steps[Math.min(st.s, q.steps.length - 1)];
    out.push({
      id: q.id, name: q.name, main: q.main, tracked: q.id === on, shared: !!q.shared, done: st.done, stepN: Math.min(st.s + 1, q.steps.length), steps: q.steps.length,
      step: st.done ? "Done" : step.text, sub: st.done ? "" : step.sub, progress: st.done ? "" : progressText(step, st, ctx),
    });
  }
  // live first, the main road first among them
  return out.sort((a, b) => Number(a.done) - Number(b.done) || Number(b.main) - Number(a.main));
}

export function progressText(step: QuestStep, st: QuestState, ctx: QuestCtx): string {
  const n = step.n ?? 1;
  if (step.k === "kill") return `${Math.min(n, Math.max(0, ctx.kills(step.kind!) - st.b))}/${n}`;
  if ((step.k === "have" || step.k === "give") && n > 1) return `${Math.min(n, anyCount(ctx, step.item!))}/${n}`;
  return "";
}

export { QUEST_BY_ID };

/** What a shut door's flag waits on in this world, followed flag to flag (the Kingsroad door on the Green Gate, the Gate on
 *  Cookie): a boss that holds it, a flag the player can set now, or a quest whose taking opens it. Null when nothing names it. */
export type DoorWait = { k: "boss"; boss: string } | { k: "flag"; flag: string } | { k: "quest"; quest: string };
export function doorWaitsOn(flag: string, worldFlags: Readonly<Record<string, unknown>>): DoorWait | null {
  for (let f: string | undefined = flag, n = 0; f && n < 4; n++) {
    const boss = Object.values(BOSSES).find((b) => b.flag === f);
    if (boss) return { k: "boss", boss: boss.id };
    const rule = WORLD_FLAGS.find((r) => r.flag === f);
    if (!rule) {
      const q = QUESTS.find((x) => x.startFlag === f);
      return q ? { k: "quest", quest: q.id } : null;
    }
    if (rule.needsFlag && !worldFlags[rule.needsFlag]) { f = rule.needsFlag; continue; }
    return { k: "flag", flag: f };
  }
  return null;
}
