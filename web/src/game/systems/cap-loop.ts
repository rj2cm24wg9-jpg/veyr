import { ITEMS, RECIPES } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";
import { PICK_BENCH } from "./copper-loop.ts";
import type { LoopCard } from "./first-loop.ts";
import { STARTER_LEVEL_CAP } from "./starter.ts";

/**
 * The beat after the Copper Sword: the first piece of armour. Sera, who paid for the wolves in hides, says what they are
 * for; fibre, the workbench, a Leather Cap, which the realm puts on whoever makes it. It is nobody's quest, as the sword is not: the game already has
 * the recipe, and this only words, counts and points. The castle road is never shut: walking up it ends the guidance.
 */
type Piece = { uid: string; id: string; name: string; kind: string; slot: string; def: number; equipped: boolean };
/** Tanic's village wool turns nothing: it is what everyone wakes in. */
const isArmour = (i: Piece) => i.kind === "armour" && i.slot !== "off" && i.def > 0;
export const wornPiece = <T extends Piece>(items: readonly T[]) => items.find((i) => isArmour(i) && i.equipped);
export const sparePiece = <T extends Piece>(items: readonly T[]) => items.filter((i) => isArmour(i) && !i.equipped).sort((a, b) => b.def - a.def)[0];

const COOKIE = QUESTS.find((q) => q.id === "q_cookie")!.steps.map((s) => s.text);
export const CAP = RECIPES.find((r) => r.id === "recipe_leather_head")!;
export const CAP_ID = CAP.out, CAP_STEPS = 3;
const NAME = ITEMS[CAP_ID].name;
/**
 * It is time for it: old enough for the recipe, young enough to be shown, and the castle still ahead. `step` is the castle
 * quest's, from zero. Alone, a step past the gate is the player's own; in a shared world a friend can have taken it.
 */
export const capTime = (level: number, solo: boolean, step: number) => level >= (CAP.level ?? 1) && level < STARTER_LEVEL_CAP && (step === 0 || (step > 0 && !solo));
/** The castle step an objective line stands for; -1 when it is following something else. */
export const castleStep = (objective: string) => COOKIE.indexOf(objective);

export type CapView = {
  objective: string; solo: boolean; level: number;
  count: (item: string) => number;
  atBench: boolean;
  /** "new" Sera has not been spoken to, "read" she has, "done" it is on, just now */
  state: "" | "new" | "read" | "done" | "over";
  /** armour found or bought, still in the bag */
  spare?: string;
  /** what was put on */
  worn?: { name: string; def: number };
};
const FROM: Record<string, string> = { mat_leather: "From Corrin's stall by the bell, or off a forest wolf", mat_fibre: "Tall nettle and flax, by the paths" };

export function capLoop(v: CapView): LoopCard | null {
  const card = (c: Pick<LoopCard, "stage" | "step" | "title" | "where"> & Partial<LoopCard>): LoopCard => ({ of: CAP_STEPS, mark: null, needs: [], ...c });
  if (v.state === "done") return card({
    stage: "done", step: CAP_STEPS, title: "Dressed for the road", mark: "goal", where: `Next: ${v.objective || "new work"}, or see the board`,
    pay: v.worn && `${v.worn.name}: +${v.worn.def} defence`,
  });
  if ((v.state !== "new" && v.state !== "read") || !capTime(v.level, v.solo, castleStep(v.objective))) return null;
  if (v.spare) return card({ stage: "equip", step: CAP_STEPS, title: "Put on your armour", where: `${v.spare}: it does no good in the bag`, act: "wear" });
  if (v.state === "new") return card({ stage: "speak", step: 1, title: "Speak to Sera", where: "By the north stakes, about those hides", mark: "sera" });
  const needs = CAP.inputs.map((i) => ({ id: i.id, name: ITEMS[i.id].name, n: i.n, have: Math.min(i.n, v.count(i.id)) }));
  const miss = needs.find((i) => i.have < i.n);
  if (miss) return card({ stage: "gather", step: 2, title: `Gather ${miss.name.toLowerCase()}`, where: FROM[miss.id], mark: miss.id === "mat_leather" ? "corrin" : (miss.id as LoopCard["mark"]), needs });
  return v.atBench ? card({ stage: "make", step: 3, title: `Make a ${NAME}`, where: "Craft it, and it goes straight on", needs, act: "craft" })
    : card({ stage: "make", step: 3, title: `Make a ${NAME}`, where: PICK_BENCH, mark: "bench", needs });
}

/** Sera's two idle lines, while this is what she has to say. */
export const seraSays = (count: (item: string) => number): [string, string] => [
  "A proper edge. Good. Now cover your head: it's the first thing a wolf goes for.",
  count("mat_leather") >= CAP.inputs.find((i) => i.id === "mat_leather")!.n
    ? "Those hides I paid you will do. Twist some fibre, and stitch a cap at the workbench."
    : "Two hides and a twist of fibre make a cap at the workbench. Corrin sells hides, if mine are spent.",
];
