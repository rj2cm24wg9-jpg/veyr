import type { LoopCard } from "./first-loop.ts";

/**
 * The morning after a newcomer's first supper (systems/meal-loop.ts): home to sleep if it is dark, then the noticeboard,
 * where the castle notice is new, and taking it: supper comes after the first armour, so the road is what is next. Words and order only: no quest, item or save field is touched, and what has
 * been done is kept on this device beside the noticeboard's own notes (ui/boardRead.ts):
 * "" not begun, "new" begun, "read" slept (or given up on the dark), "done" notice taken, "over" finished with.
 */
export const RESTED_TOAST = "You rest. Mended."; // the bedroll's own words (Game.ts)
export const TAKEN_MS = 9_000;
export type DawnState = "" | "new" | "read" | "done" | "over";

export function dawnCard(v: { state: DawnState; night: boolean }): LoopCard | null {
  const card = (stage: LoopCard["stage"], step: number, title: string, where: string, mark: LoopCard["mark"] = null): LoopCard => ({ stage, step, of: 3, title, where, mark, needs: [] });
  if (v.state === "new" && v.night) return card("road", 1, "Sleep till first light", "Your bedroll in Hearthfen, just south-west of the bell");
  if (v.state === "new" || v.state === "read") return card("read", 2, "First dawn", "Home to Hearthfen: a new notice is up beside the road", "board");
  if (v.state === "done") return card("done", 3, "The castle road is yours", "North through the Giant Forest, up the hill");
  return null;
}

/** Whether the morning is still to be begun: supper just eaten, and the castle still ahead. */
export const dawnBegins = (state: DawnState, ate: boolean, castleAhead: boolean) => state === "" && ate && castleAhead;
