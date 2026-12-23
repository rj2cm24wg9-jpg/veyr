import { ITEMS, RECIPES } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";

/**
 * A new character's first loop: wake, read the noticeboard, speak to Tanic, gather, make a knife, go back to him, done.
 * It only words and orders what the game already asks for ("The Bell Rang"); the quest itself decides every step.
 */
export type LoopStage = "read" | "speak" | "gather" | "make" | "return" | "done";
/** What the marker in the world stands over. */
export type LoopMark = "board" | "mat_flint" | "mat_wood" | null;
export type LoopView = {
  /** the game's own objective line */
  objective: string;
  count: (item: string) => number;
  /** Tanic has seen the knife (he gives the ember then) */
  ember: boolean;
  /** this character has read the board */
  read: boolean;
  /** this character was seen inside the loop, so its end is worth marking */
  begun: boolean;
};
export type LoopCard = {
  stage: LoopStage; step: number; title: string; where: string; mark: LoopMark;
  needs: { id: string; name: string; have: number; n: number }[];
};

export const LOOP_STEPS = 5;
const KNIFE = RECIPES.find((r) => r.id === "recipe_stone_knife")!;
const BELL = QUESTS.find((q) => q.id === "q_bell")!;
const [SPEAK, EDGE, SHOW] = BELL.steps.map((s) => s.text);
/** the knife step, in this build's words and in the ones the first-steps tracker uses */
const EDGE_LINES = new Set([EDGE, "Gather for a Stone Knife", "Make a Stone Knife"]);
const FROM: Record<string, string> = { mat_flint: "On the creek banks, north of the palisade", mat_wood: "Fallen limbs, by the forest path" };
export const LOOP_PAY = `${BELL.rewards.xp} XP, ${BELL.rewards.crowns} crowns`;

export function firstLoop(v: LoopView): LoopCard | null {
  const card = (stage: LoopStage, step: number, title: string, where: string, mark: LoopMark = null, needs: LoopCard["needs"] = []): LoopCard => ({ stage, step, title, where, mark, needs });
  if (v.ember) return v.begun ? card("done", LOOP_STEPS, "First notice done", `Next: ${v.objective || "new work"}, or see the board`, "board") : null;
  if (v.objective === SPEAK) {
    return v.read ? card("speak", 2, SPEAK, "Workshop lane, west of the bell")
      : card("read", 1, "Read the noticeboard", "Beside the road, just ahead", "board");
  }
  if (EDGE_LINES.has(v.objective)) {
    const needs = KNIFE.inputs.map((i) => ({ id: i.id, name: ITEMS[i.id].name, n: i.n, have: Math.min(i.n, v.count(i.id)) }));
    const miss = needs.find((i) => i.have < i.n);
    return miss ? card("gather", 3, `Gather ${miss.name.toLowerCase()}`, FROM[miss.id], miss.id as LoopMark, needs)
      : card("make", 4, "Make a Stone Knife", "Open your bag, choose Craft", null, needs);
  }
  if (v.objective === SHOW) return card("return", 5, "Return to Tanic", "Show him the knife, in Workshop lane");
  return null; // following something else: the ordinary tracker has it
}
