import { QUEST_BY_ID, type QuestDef } from "../data/quests.ts";
import { BOSSES } from "../data/bosses.ts";
import { ZONES, type ZoneId } from "../data/zones.ts";
import { canStart, type QuestBook, type QuestCtx } from "./quests.ts";
import { DUN, PATH_SHRINE } from "../world/layout.ts";

/**
 * The trail from Cookie to Bram, as the player meets it in the world: where the two missions of the Warden
 * chain are picked up at Cookie's own courtyard, what the lit hand stands over, and when the grove path is lit.
 *
 * It keeps no state. Everything is read from the quest book and the world's flags, both of which the realm
 * owns, so a save, a reload, a late joiner and a veteran all see the right thing. Until the chain's quests are
 * in data/quests.ts it finds nothing to show and stays out of the way.
 */

export const TRAIL_QUEST = "q_chalk_hands";
export const OATH_QUEST = "q_warden_oath";

type Defs = Readonly<Record<string, QuestDef | undefined>>;
type Spot = { x: number; z: number };

/** The wooden children by the courtyard's way out; the last has been turned to the wall. Angles round the arena, from +x. */
const ROW = [0.72, 0.86, 1.0, 1.16] as const;
const on = (a: number, r: number) => ({ x: DUN.arena.x + Math.cos(a) * r, z: DUN.arena.z + Math.sin(a) * r });
const exit = { x: DUN.arena.x, z: DUN.arena.z + DUN.arena.r };
export const CHILDREN: readonly (Spot & { yaw: number })[] = ROW.map((a, i) => {
  const last = i === ROW.length - 1;
  const p = on(a, last ? 13.55 : 13.1);
  return { ...p, yaw: last ? Math.PI / 2 - a : Math.atan2(exit.x - p.x, exit.z - p.z) };
});
export const TURNED_CHILD = CHILDREN[CHILDREN.length - 1];
/** the hand on the wall in front of it: on the painted band's face */
export const WALL_HAND = { ...on(ROW[ROW.length - 1], 14.12), yaw: Math.atan2(-Math.cos(ROW[ROW.length - 1]), -Math.sin(ROW[ROW.length - 1])) };

/** Lanterns up the fork to the grove, one side then the other, lit once Bram has laid it down. They stop outside his ring. */
export const GROVE_LANTERNS: readonly Spot[] = (() => {
  const out: Spot[] = [];
  let run = 0;
  let next = 1.5;
  for (let i = 1; i < PATH_SHRINE.length; i++) {
    const [ax, az] = PATH_SHRINE[i - 1];
    const [bx, bz] = PATH_SHRINE[i];
    const d = Math.hypot(bx - ax, bz - az);
    run += d;
    if (!d || run < next) continue;
    if (Math.hypot(bx - BOSSES.bram.x, bz - BOSSES.bram.z) < BOSSES.bram.r + 1.5) break;
    const side = out.length % 2 ? -1 : 1;
    out.push({ x: bx + (-(bz - az) / d) * side * 2.1, z: bz + ((bx - ax) / d) * side * 2.1 });
    next += 5.5;
  }
  return out;
})();

export const CHILD_LINES = {
  offer: [
    "Four wooden children, set out facing the gate. Somebody turned the last one to the wall.",
    "Its hand is pegged over a mark in the stone. Under it is another hand, small, in brass. It has been touched until it shone.",
    "This was a drill. The children were taught to look for the hand, and to go where it points.",
    "It points out of the castle. Down the hill, and into the trees.",
  ],
  after: ["The brass hand is warm from yours. It still points into the trees."],
};

export type TrailView = {
  /** the chain is in this build: the wooden children stand in the courtyard */
  here: boolean;
  /** what the turned child has for the player: the trail to take up, a second look, or nothing yet */
  child: "offer" | "look" | null;
  /** the lit hand: the place it stands over (world metres), or the person it follows */
  marker: { zone: ZoneId; x: number; z: number; over: "child" | "stone" | "boss" } | { npc: string } | null;
  /** Bram is down in this world: the way to the grove is lit for everybody in it */
  lit: boolean;
};

const NOTHING: TrailView = { here: false, child: null, marker: null, lit: false };

/** The realm holds the quest and would let this player take it now. */
function open(q: QuestDef, book: QuestBook, ctx: QuestCtx): boolean {
  return (!ctx.hostedQuestIds || ctx.hostedQuestIds.has(q.id)) && canStart(book, q, ctx.level, ctx.content);
}

export function trailView(book: QuestBook, ctx: QuestCtx, defs: Defs = QUEST_BY_ID): TrailView {
  const trail = defs[TRAIL_QUEST];
  const oath = defs[OATH_QUEST];
  if (!trail || !oath) return NOTHING;
  const child = !ctx.worldFlag(BOSSES.cookie.flag) ? null : book[trail.id] ? "look" : open(trail, book, ctx) ? "offer" : null;
  return { here: true, child, lit: ctx.worldFlag(BOSSES.bram.flag), marker: markerFor([trail, oath], book, ctx, child) };
}

function markerFor(chain: QuestDef[], book: QuestBook, ctx: QuestCtx, child: TrailView["child"]): TrailView["marker"] {
  for (const q of chain) {
    const st = book[q.id];
    if (st?.done) continue;
    if (!st) {
      if (q === chain[0] && child === "offer" && ctx.zone === BOSSES.cookie.zone) return { zone: BOSSES.cookie.zone, x: TURNED_CHILD.x, z: TURNED_CHILD.z, over: "child" };
      return open(q, book, ctx) ? { npc: q.giver } : null;
    }
    const step = q.steps[st.s];
    if (!step) return null;
    if (step.npc) return { npc: step.npc };
    if (!step.zone || step.x === undefined || step.z === undefined) return null;
    return { zone: step.zone, x: ZONES[step.zone].ox + step.x, z: step.z, over: step.k === "flag" ? "boss" : "stone" };
  }
  return null;
}

/** The objective line keeps to the chain: a player who was following the trail follows the oath when it is taken. */
export const carryFollow = (book: QuestBook, following: string | null) => following === TRAIL_QUEST && !!book[TRAIL_QUEST]?.done && !!book[OATH_QUEST] && !book[OATH_QUEST].done;
