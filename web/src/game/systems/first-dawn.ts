import type { LoopCard } from "./first-loop.ts";

/**
 * The morning after a newcomer's first supper (systems/meal-loop.ts): home to sleep if it is dark, then the noticeboard,
 * where Sera's notice is new, and taking it. Words and order only: no quest, item or save field is touched, and what has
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
  if (v.state === "done") return card("done", 3, "Sera's notice is yours", "She is waiting by the north stakes");
  return null;
}

/** Whether the morning is still to be begun: supper just eaten, and Sera not yet spoken to. */
export const dawnBegins = (state: DawnState, ate: boolean, seraWaiting: boolean) => state === "" && ate && seraWaiting;
