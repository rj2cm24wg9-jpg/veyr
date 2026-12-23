import { ITEMS, RECIPES } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";
import type { LoopCard } from "./first-loop.ts";

/**
 * The beat after Sera's wolves: "Copper for Mara". Gather for a Stone Pick, make it at the bench, speak to Mara, break
 * copper out of the creek, bring it to her, done. As before, the game decides every step; this words, counts and points.
 */
export type CopperView = {
  /** the game's own objective line */
  objective: string;
  count: (item: string) => number;
  /** standing at a workbench */
  atBench: boolean;
  /** Mara has been answered: just now ("done"), or some time ago ("over") */
  answered: "" | "done" | "over";
};

const MARA = QUESTS.find((q) => q.id === "q_mara")!, BRING = MARA.steps[0];
const PICK = RECIPES.find((r) => r.id === "recipe_stone_pick")!, NAME = ITEMS[PICK.out].name;
export const COPPER_STEPS = 5;
export const PICK_BENCH = "At the workbench, north of Mara's forge";
const FROM: Record<string, string> = {
  mat_flint: "On the creek banks, north of the palisade", mat_wood: "Fallen limbs, by the forest path", mat_fibre: "Tall nettle and flax, by the paths",
};
const { xp, crowns, items } = MARA.rewards;
const PAY = `Earned ${xp} XP, ${crowns} crowns, ${items.map(([id, n]) => `${n} ${ITEMS[id].name.toLowerCase()}${n > 1 ? "s" : ""}`).join(", ")}`;

export function copperLoop({ objective, count, atBench, answered }: CopperView): LoopCard | null {
  const card = (c: Pick<LoopCard, "stage" | "step" | "title" | "where"> & Partial<LoopCard>): LoopCard => ({ of: COPPER_STEPS, mark: "goal", needs: [], ...c });
  if (answered === "done") return card({ stage: "done", step: COPPER_STEPS, title: "Third notice done", where: `Next: ${objective || "new work"}, or see the board`, mark: "board", pay: PAY });
  if (answered) return null; // a pick wanted later, for something else, is ordinary work
  const need = (id: string, n: number) => ({ id, name: ITEMS[id].name, n, have: Math.min(n, count(id)) });
  if (objective === `Gather for a ${NAME}` || objective === `Make a ${NAME}`) {
    const needs = PICK.inputs.map((i) => need(i.id, i.n)), miss = needs.find((i) => i.have < i.n);
    if (miss) return card({ stage: "gather", step: 1, title: `Gather ${miss.name.toLowerCase()}`, where: FROM[miss.id], mark: miss.id as LoopCard["mark"], needs });
    return atBench ? card({ stage: "make", step: 2, title: `Make a ${NAME}`, where: "You have everything it takes", needs, act: "craft", mark: null })
      : card({ stage: "make", step: 2, title: `Make a ${NAME}`, where: PICK_BENCH, needs });
  }
  if (objective === "Speak to Mara") return card({ stage: "speak", step: 3, title: objective, where: "At her forge, east of the bell" });
  if (objective === BRING.text) {
    const copper = need(BRING.item!, BRING.n!);
    return copper.have < copper.n
      ? card({ stage: "gather", step: 4, title: "Mine copper", where: "Green-flecked rocks, along the creek", mark: "mat_copper", needs: [copper] })
      : card({ stage: "return", step: 5, title: "Return to Mara", where: "At her forge, east of the bell", needs: [copper] });
  }
  return null;
}
