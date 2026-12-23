import { ITEMS } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";

/**
 * In a shared world, friends who have opened the castle carry a newcomer's main road straight to Cookie, and the game's
 * own guidance to Sera's wolves and Mara's copper stops there (systems/starter.ts). The work is still there to be had, so
 * the board offers to put it back on the objective line. These are the lines the game would have shown until its giver
 * has been spoken to; after that the quest itself is followed.
 */
const WOLVES = QUESTS.find((q) => q.id === "q_wolves")!, MARA = QUESTS.find((q) => q.id === "q_mara")!, COOKIE = "q_cookie";
const PICKS = Object.values(ITEMS).filter((i) => i.kind === "weapon" && i.moveset.includes("pick")).map((i) => i.id);

/** The main road has gone past the castle's gate, whoever opened it. `stepN` counts from one. */
export const pathLost = (journal: readonly { id: string; done: boolean; stepN: number }[]) => journal.some((j) => j.id === COOKIE && (j.done || j.stepN > 1));

export type LostWork = "wolves" | "copper";
export const LOST: Record<string, LostWork> = { [WOLVES.id]: "wolves", [MARA.id]: "copper" };

/** What the objective line said for this work before the path was lost. */
export function lostLine(work: LostWork, count: (item: string) => number): string {
  if (work === "wolves") return "Speak to Sera";
  // copper sits in veins only a pick breaks
  const { item, n } = MARA.steps[0];
  return PICKS.some((id) => count(id) > 0) || count(item!) >= n! ? "Speak to Mara" : "Make a Stone Pick";
}

/** What the game says as the work is taken: the quest to follow from then on. */
export const lostTaken = (toast: string) => [WOLVES, MARA].find((q) => toast === `New quest: ${q.steps[0].text}`)?.id ?? null;
