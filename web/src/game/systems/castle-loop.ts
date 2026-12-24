import { QUESTS } from "../data/quests.ts";
import type { HungerState } from "./hunger.ts";
import type { LoopCard } from "./first-loop.ts";

/**
 * The beat after the Copper Sword, and the last of the first twenty minutes: the castle road, the brass weight, the
 * rocking horse, Cookie. It only words, numbers and points at what "Caller Cookie" already asks for; the quest decides every step.
 */
export type CastleView = {
  /** the game's own objective line */
  objective: string;
  /** inside the castle: the gold marker belongs to the open country, so the compass alone points the way there */
  inside: boolean;
  hunger: HungerState;
  /** Cookie has fallen, and it has not been acknowledged yet */
  answered: boolean;
};

export const CASTLE_ID = "q_cookie";
const COOKIE = QUESTS.find((q) => q.id === CASTLE_ID)!, [FIND, WEIGHT, HORSE, FIGHT] = COOKIE.steps;
export const CASTLE_STEPS = COOKIE.steps.length;
/** the objective line while the castle is still to be found: the waymarks up the north road stand for this */
export const CASTLE_ROAD = FIND.text;
const PAY = `Earned ${COOKIE.rewards.xp} XP, ${COOKIE.rewards.crowns} crowns`;

export function castleLoop({ objective, inside, hunger, answered }: CastleView): LoopCard | null {
  const card = (c: Pick<LoopCard, "stage" | "step" | "title" | "where"> & Partial<LoopCard>): LoopCard => ({ of: CASTLE_STEPS, mark: inside ? null : "goal", needs: [], ...c });
  // another player in a shared world can have done a step already, and anyone can walk back out: then the castle itself comes first
  const there = (sub: string) => (inside ? sub : "In Cookie's castle, north through the forest");
  // the board said to go fed: say so while there is still time to
  if (objective === FIND.text) return card({ stage: "road", step: 1, title: FIND.text, where: hunger === "hungry" || hunger === "starving" ? "Eat something first, then north through the forest" : FIND.sub });
  if (objective === WEIGHT.text) return card({ stage: "weight", step: 2, title: WEIGHT.text, where: there(WEIGHT.sub) });
  if (objective === HORSE.text) return card({ stage: "horse", step: 3, title: "Silence the horse", where: there("It rocks in the toy gallery. Then the painted door") });
  if (objective === FIGHT.text) return card({ stage: "fight", step: 4, title: FIGHT.text, where: there(FIGHT.sub) });
  if (answered) return card({ stage: "done", step: CASTLE_STEPS, title: "Cookie is beaten", where: `Next: ${objective || "new work"}`, mark: inside ? null : "board", pay: PAY });
  return null;
}
