import { ITEMS, RECIPES } from "../data/items.ts";
import { PICK_BENCH } from "./copper-loop.ts";
import type { LoopCard } from "./first-loop.ts";
import { hasPick } from "./lost-path.ts";

/**
 * The beat after Mara's copper: a Copper Sword off her forge, and then the castle road. Gather for it, forge it, armed.
 * It is nobody's quest: the game's own starter guidance asks for it (systems/starter.ts), and this words, counts and points.
 */
export type SwordView = {
  /** the game's own objective line */
  objective: string;
  count: (item: string) => number;
  /** standing at a forge */
  atForge: boolean;
  /** the sword is made: just now ("done"), or some time ago ("over") */
  made: "" | "done" | "over";
  /** what comes next, when that is not the objective line */
  next?: Pick<LoopCard, "title" | "mark">;
};

const SWORD = RECIPES.find((r) => r.id === "recipe_copper_sword")!, OUT = ITEMS[SWORD.out], KNIFE = ITEMS.wpn_stone_knife;
export const SWORD_ID = SWORD.out, SWORD_STEPS = 3;
export const SWORD_FORGE = "At Mara's forge, east of the bell";
const FROM: Record<string, string> = {
  mat_copper: "Green-flecked rocks, along the creek", mat_wood: "Fallen limbs, by the forest path", mat_flint: "On the creek banks, north of the palisade",
};

export function swordLoop({ objective, count, atForge, made, next }: SwordView): LoopCard | null {
  const card = (c: Pick<LoopCard, "stage" | "step" | "title" | "where"> & Partial<LoopCard>): LoopCard => ({ of: SWORD_STEPS, mark: "goal", needs: [], ...c });
  // the sword is for the castle: say so while naming the step before it
  const then = next?.title || objective || "new work";
  if (made === "done") return card({
    stage: "done", step: SWORD_STEPS, title: "Armed for the road", where: `Next: ${then}, ${/Cookie/.test(then) ? "or see the board" : "then north to Cookie"}`, mark: next ? next.mark : "goal",
    pay: `${OUT.name}: ${OUT.damage} damage to the knife's ${KNIFE.damage}`,
  });
  if (made || (objective !== `Gather for a ${OUT.name}` && objective !== `Make a ${OUT.name}`)) return null;
  const needs = SWORD.inputs.map((i) => ({ id: i.id, name: ITEMS[i.id].name, n: i.n, have: Math.min(i.n, count(i.id)) }));
  const miss = needs.find((i) => i.have < i.n);
  // the game says "Gather for" and has asked for a pick already; put back from the board (lost-path.ts), nobody has
  if (miss?.id === "mat_copper" && objective.startsWith("Make") && !hasPick(count)) return card({ stage: "gather", step: 1, title: "Make a Stone Pick", where: `Copper needs one. ${PICK_BENCH}`, mark: "bench", needs });
  if (miss) return card({ stage: "gather", step: 1, title: `Gather ${miss.name.toLowerCase()}`, where: FROM[miss.id], mark: miss.id as LoopCard["mark"], needs });
  return atForge ? card({ stage: "make", step: 2, title: `Make a ${OUT.name}`, where: "You have everything it takes", needs, act: "craft", mark: null })
    : card({ stage: "make", step: 2, title: `Make a ${OUT.name}`, where: SWORD_FORGE, needs });
}
