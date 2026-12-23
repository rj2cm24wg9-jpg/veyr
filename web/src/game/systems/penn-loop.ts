import { ITEMS } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";
import type { LoopCard } from "./first-loop.ts";

/**
 * Old Penn's errand, "Smoke and Bees", taken off the noticeboard whenever the player likes: speak to them, gather four
 * fibre, bring it back, done. It is off the starter path, so until Penn has been spoken to only the board's choice says
 * it is wanted; from then on the game's own objective line decides every step.
 */
export type PennView = {
  /** the game's own objective line */
  objective: string;
  count: (item: string) => number;
  /** picked on the board, and Penn has not been spoken to yet */
  picked: boolean;
  /** Penn has been answered, and it has not been acknowledged yet */
  answered: boolean;
};

export const PENN_ID = "q_penn";
const PENN = QUESTS.find((q) => q.id === PENN_ID)!, BRING = PENN.steps[0];
export const PENN_STEPS = 3;
const HIVES = "By the hives, east of the road";
const PAY = `Earned ${PENN.rewards.xp} XP, ${PENN.rewards.crowns} crowns`;

export function pennLoop({ objective, count, picked, answered }: PennView): LoopCard | null {
  const card = (c: Pick<LoopCard, "stage" | "step" | "title" | "where"> & Partial<LoopCard>): LoopCard => ({ of: PENN_STEPS, mark: "goal", needs: [], ...c });
  if (objective === BRING.text) {
    const n = BRING.n!, fibre = { id: BRING.item!, name: ITEMS[BRING.item!].name, n, have: Math.min(n, count(BRING.item!)) };
    return fibre.have < n
      ? card({ stage: "gather", step: 2, title: "Gather fibre", where: "Tall nettle and flax, by the paths", mark: "mat_fibre", needs: [fibre] })
      : card({ stage: "return", step: 3, title: "Return to Old Penn", where: HIVES, needs: [fibre] });
  }
  if (answered) return card({ stage: "done", step: PENN_STEPS, title: "Penn's notice done", where: `Next: ${objective || "new work"}, or see the board`, mark: "board", pay: PAY });
  return picked ? card({ stage: "speak", step: 1, title: "Speak to Old Penn", where: HIVES, mark: "hives" }) : null;
}

/** What the game says as Penn's work is taken. */
export const pennTaken = (toast: string) => toast === `New quest: ${BRING.text}`;
