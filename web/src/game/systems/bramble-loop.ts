import { QUESTS } from "../data/quests.ts";
import type { LoopCard } from "./first-loop.ts";

/**
 * Captain Bramble's errand, "Timber over Stone", taken off the noticeboard whenever the player likes: speak to them, walk
 * the east road to the Broken Kingsbridge, come back and say how the timber holds. Nothing to gather or fight for.
 * Off the starter path like Penn's: until Bramble has been spoken to only the board's choice says it is wanted.
 * (Not Old Mabry's walk: its second stop is the ruined shrine, and Bram wakes there.)
 */
export type BrambleView = {
  /** the game's own objective line */
  objective: string;
  /** picked on the board, and Bramble has not been spoken to yet */
  picked: boolean;
  /** Bramble has been answered, and it has not been acknowledged yet */
  answered: boolean;
};

export const BRAMBLE_ID = "q_bridge_timber";
const TIMBER = QUESTS.find((q) => q.id === BRAMBLE_ID)!, [LOOK, BACK] = TIMBER.steps;
export const BRAMBLE_STEPS = 1 + TIMBER.steps.length;
const PAY = `Earned ${TIMBER.rewards.xp} XP, ${TIMBER.rewards.crowns} crowns`;

export function brambleLoop({ objective, picked, answered }: BrambleView): LoopCard | null {
  const card = (c: Pick<LoopCard, "stage" | "step" | "title" | "where"> & Partial<LoopCard>): LoopCard => ({ of: BRAMBLE_STEPS, mark: "goal", needs: [], ...c });
  if (objective === LOOK.text) return card({ stage: "bridge", step: 2, title: "Inspect the bridge", where: "East road, to the middle of the Broken Kingsbridge" });
  if (objective === BACK.text) return card({ stage: "return", step: 3, title: "Report to Bramble", where: "Still walking the stakes" });
  if (answered) return card({ stage: "done", step: BRAMBLE_STEPS, title: "Bramble's notice done", where: `Next: ${objective || "new work"}, or see the board`, mark: "board", pay: PAY });
  // on a round and never long in one place, so there is nowhere honest to hang a marker until the game follows them itself
  return picked ? card({ stage: "speak", step: 1, title: "Speak to Bramble", where: "Walking the stakes: south gate, bell, east side", mark: null }) : null;
}

/** What the game says as Bramble's work is taken. */
export const brambleTaken = (toast: string) => toast === `New quest: ${LOOK.text}`;
