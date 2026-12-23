import { ITEMS, RECIPES } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";

/**
 * A new character's first loop: wake, read the noticeboard, speak to Tanic, gather, make a knife, go back to him, done.
 * It only words and orders what the game already asks for ("The Bell Rang"); the quest itself decides every step.
 */
export type LoopStage = "read" | "speak" | "gather" | "make" | "equip" | "hunt" | "dress" | "road" | "weight" | "horse" | "fight" | "bridge" | "return" | "done";
/** What the marker in the world stands over; "goal" is wherever the game's own objective is. */
export type LoopMark = "board" | "goal" | "hives" | "sera" | "mara" | "bench" | "corrin" | "mat_flint" | "mat_wood" | "mat_fibre" | "mat_copper" | null;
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
  /** a weapon carried while the hands are empty: its name */
  sheathed?: string;
};
export type LoopCard = {
  stage: LoopStage; step: number; of: number; title: string; where: string; mark: LoopMark;
  needs: { id: string; name: string; have: number; n: number }[];
  /** what the finished loop paid */
  pay?: string;
  /** the one tap that does this step */
  act?: "craft" | "equip" | "wear";
};

export const LOOP_STEPS = 5;
const KNIFE = RECIPES.find((r) => r.id === "recipe_stone_knife")!;
const BELL = QUESTS.find((q) => q.id === "q_bell")!;
const [SPEAK, EDGE, SHOW] = BELL.steps.map((s) => s.text);
/** the knife step, in this build's words and in the ones the first-steps tracker uses */
const EDGE_LINES = new Set([EDGE, "Gather for a Stone Knife", "Make a Stone Knife"]);
const FROM: Record<string, string> = { mat_flint: "On the creek banks, north of the palisade", mat_wood: "Fallen limbs, by the forest path" };
const PAY = `Earned ${BELL.rewards.xp} XP, ${BELL.rewards.crowns} crowns and the ember`;

export function firstLoop(v: LoopView): LoopCard | null {
  const card = (stage: LoopStage, step: number, title: string, where: string, mark: LoopMark = null, needs: LoopCard["needs"] = []): LoopCard => ({ stage, step, of: LOOP_STEPS, title, where, mark, needs });
  if (v.ember) return v.begun ? { ...card("done", LOOP_STEPS, "First notice done", `Next: ${v.objective || "new work"}, or see the board`, "board"), pay: PAY } : null;
  if (v.objective === SPEAK) {
    return v.read ? card("speak", 2, SPEAK, "Workshop lane, west of the bell")
      : card("read", 1, "Read the noticeboard", "Beside the road, just ahead", "board");
  }
  if (EDGE_LINES.has(v.objective)) {
    const needs = KNIFE.inputs.map((i) => ({ id: i.id, name: ITEMS[i.id].name, n: i.n, have: Math.min(i.n, v.count(i.id)) }));
    const miss = needs.find((i) => i.have < i.n);
    return miss ? card("gather", 3, `Gather ${miss.name.toLowerCase()}`, FROM[miss.id], miss.id as LoopMark, needs)
      : { ...card("make", 4, "Make a Stone Knife", "You have everything it takes", null, needs), act: "craft" };
  }
  if (v.objective === SHOW && v.sheathed) return { ...card("equip", 4, "Equip your weapon", `${v.sheathed}: it does no good in the bag`), act: "equip" };
  if (v.objective === SHOW) return card("return", 5, "Return to Tanic", "Show him the knife, in Workshop lane");
  return null; // following something else: the ordinary tracker has it
}
