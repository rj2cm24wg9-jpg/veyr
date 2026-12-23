import { ITEMS } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";
import type { LoopMark, LoopStage } from "./first-loop.ts";

/**
 * A player who has walked to the castle early has ended the game's own guidance to Sera's wolves and Mara's copper
 * (systems/starter.ts); friends opening it does not. The work is still there to be had, so
 * the board offers to put it back on the objective line. These are the lines the game would have shown until its giver
 * has been spoken to; after that the quest itself is followed. The Copper Sword has no quest: its line stands until it is made.
 */
const WOLVES = QUESTS.find((q) => q.id === "q_wolves")!, MARA = QUESTS.find((q) => q.id === "q_mara")!, COOKIE = "q_cookie";
const PICKS = Object.values(ITEMS).filter((i) => i.kind === "weapon" && i.moveset.includes("pick")).map((i) => i.id);

/** The main road has gone past the castle's gate, whoever opened it. `stepN` counts from one. */
export const pathLost = (journal: readonly { id: string; done: boolean; stepN: number }[]) => journal.some((j) => j.id === COOKIE && (j.done || j.stepN > 1));

/** The game's own guidance is still giving this work, so nothing has to be put back. */
export const guided = (objective: string) => /^(Speak to (Sera|Mara)|(Make|Gather for) a (Stone Pick|Copper Sword))$/.test(objective);

export type LostWork = "wolves" | "copper" | "sword";
/** By the notice it is offered on: the sword is what "Caller Cookie" asks for first. */
export const LOST: Record<string, LostWork> = { [WOLVES.id]: "wolves", [MARA.id]: "copper", [COOKIE]: "sword" };

/** What the objective line said for this work before the path was lost. */
export function lostLine(work: LostWork, count: (item: string) => number): string {
  if (work === "wolves") return "Speak to Sera";
  if (work === "sword") return "Make a Copper Sword";
  return pickless(count) ? "Make a Stone Pick" : "Speak to Mara";
}

/** Copper sits in veins only a pick breaks: Mara's four are still to be mined, and there is nothing to mine them with. */
export const hasPick = (count: (item: string) => number) => PICKS.some((id) => count(id) > 0);
const pickless = (count: (item: string) => number) => !hasPick(count) && count(MARA.steps[0].item!) < MARA.steps[0].n!;
/** Mara's work taken with no pick: the starter guidance would ask for one first, so with it gone this does. */
export const copperLine = (objective: string, count: (item: string) => number) => (objective === MARA.steps[0].text && pickless(count) ? "Make a Stone Pick" : objective);

/** Where that line's marker stands, when it is not a gathering spot: its giver, the bench a pick is made at, or Mara's forge. */
export const lostMark = (work: LostWork, stage: LoopStage): LoopMark =>
  work === "wolves" ? (stage === "speak" ? "sera" : null) : work === "copper" && stage === "make" ? "bench" : stage === "speak" || stage === "make" ? "mara" : null;

/** What the game says as the work is taken: the quest to follow from then on. */
export const lostTaken = (toast: string) => [WOLVES, MARA].find((q) => toast === `New quest: ${q.steps[0].text}`)?.id ?? null;
