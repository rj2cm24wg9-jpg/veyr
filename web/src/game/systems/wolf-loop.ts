import { ITEMS } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";
import type { LoopCard } from "./first-loop.ts";

/**
 * The beat after Tanic's knife: Sera's "Wolves at Dusk". Speak to her, thin the pack, dress each one, go back, done.
 * As in the first loop, the quest decides every step; this only words it and counts it.
 */
export type WolfView = {
  /** the game's own two objective lines */
  objective: string; sub: string;
  /** Sera has been answered, and it has not been acknowledged yet */
  answered: boolean;
  /** a weapon carried while the hands are empty: its name */
  sheathed?: string;
};

const WOLVES = QUESTS.find((q) => q.id === "q_wolves")!;
const [THIN, TELL] = WOLVES.steps;
const SPEAK = "Speak to Sera", DRESS = `Dress the ${THIN.kind}`; // the button beside the carcass says "Skin the wolf", so the card does too
export const WOLF_STEPS = 3;
const { xp, crowns, items } = WOLVES.rewards;
const PAY = `Earned ${xp} XP, ${crowns} crowns, ${items.map(([id, n]) => `${n} ${ITEMS[id].name.toLowerCase()}`).join(", ")}`;

export function wolfLoop({ objective, sub, answered, sheathed }: WolfView): LoopCard | null {
  const card = (c: Pick<LoopCard, "stage" | "step" | "title" | "where"> & Partial<LoopCard>): LoopCard => ({ of: WOLF_STEPS, mark: "goal", needs: [], ...c });
  if (objective === SPEAK) return card({ stage: "speak", step: 1, title: SPEAK, where: "By the north stakes, on the forest road" });
  if (objective === THIN.text || objective === DRESS) {
    const n = THIN.n!, have = Math.min(n, Number(/(\d+)\/\d+$/.exec(sub)?.[1] ?? 0));
    const needs = [{ id: "", name: "Wolves", have, n }];
    if (objective === THIN.text && sheathed) return card({ stage: "equip", step: 2, title: "Equip your weapon", where: `${sheathed}: wolves are no work for bare hands`, needs, act: "equip" });
    return objective === DRESS
      ? card({ stage: "dress", step: 2, title: `Skin the ${THIN.kind}`, where: "Kneel by it. It counts once skinned", needs })
      : card({ stage: "hunt", step: 2, title: THIN.text, where: THIN.sub, needs });
  }
  if (objective === TELL.text) return card({ stage: "return", step: 3, title: "Return to Sera", where: "The pack is thinned. By the north stakes" });
  if (answered) return card({ stage: "done", step: WOLF_STEPS, title: "Second notice done", where: `Next: ${objective || "new work"}, or see the board`, mark: "board", pay: PAY });
  return null;
}

/** The game's own announcement that a quest's giver has been answered. */
export const questAnswered = (id: string, b: { title: string; sub: string } | null) =>
  !!b && b.title === QUESTS.find((q) => q.id === id)!.name && b.sub.startsWith("Quest complete");
