/**
 * The first stone pick (Notion "The Second Bell", first twenty minutes): from the fibre and wood in the chest at home to the
 * flint, the bench and the first stone. It reads only what is carried and the realm's chest flag, so a reload part way picks
 * up at the right step; a note on this device says the trail has begun: "" not yet, "read", "done", "over".
 */
import { RECIPES } from "../data/items.ts";

export const PICK_RECIPE = RECIPES.find((r) => r.id === "recipe_stone_pick")!;
export const PICK_DONE_MS = 12_000;
export const PICK_LEVEL = 4;
export type PickState = "" | "read" | "done" | "over";
export type PickStep = "flint" | "wood" | "fibre" | "make" | "stone";

export type PickView = { ember: boolean; level: number; chest: boolean; hasPick: boolean; count: (id: string) => number };

/** The step in hand, or null when the pick is made and stone has been broken for it. */
export function pickStep(v: Pick<PickView, "hasPick" | "count">): PickStep | null {
  if (v.hasPick) return v.count("mat_stone") > 0 ? null : "stone";
  const short = PICK_RECIPE.inputs.find((i) => v.count(i.id) < i.n);
  return short ? (short.id.slice(4) as PickStep) : "make";
}

export function pickNext(state: PickState, v: PickView): PickState {
  if (state === "") return v.ember && v.chest && !v.hasPick && v.level <= PICK_LEVEL ? "read" : "";
  if (state === "read" && pickStep(v) === null) return "done";
  return state;
}

export type TrailCard = { title: string; sub: string; done: boolean };
/** `digs`: the ground itself can be dug here, not only the rocks that stand on it. */
export function pickCard(state: PickState, v: Pick<PickView, "hasPick" | "count">, atBench: boolean, digs = false): TrailCard | null {
  if (state === "done") return { title: "Pick and stone", sub: "The copper in the creek will give to it now." + (digs ? " Its vein runs on below." : ""), done: true };
  if (state !== "read") return null;
  const step = pickStep(v);
  if (!step) return null;
  const have = (id: string) => { const n = PICK_RECIPE.inputs.find((i) => i.id === id)!.n; return `${Math.min(n, v.count(id))} of ${n}`; };
  const sub = {
    flint: `Gather flint by the creek: ${have("mat_flint")}.`,
    wood: `Gather wood: ${have("mat_wood")}.`,
    fibre: `Gather fibre: ${have("mat_fibre")}.`,
    make: atBench ? "Open the workbench and make it." : "You have it all. Take it to the workbench.",
    stone: digs ? "Now break some stone, or dig down to it." : "Now break some stone.",
  }[step];
  return { title: "A stone pick", sub, done: false };
}
