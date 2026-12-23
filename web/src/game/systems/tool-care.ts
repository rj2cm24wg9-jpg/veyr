import { ITEMS } from "../content.ts";
import type { Stack } from "../rules.ts";
import { piecePoint, type Piece } from "./homestead.ts";

/**
 * An axe's edge, kept in single player: it dulls with the trees it fells and is put back at the wheel on a homestead bench.
 * It never breaks and never stops a tree being cut: a blunt axe is only as slow as bare hands. Kept by kind of axe
 * (codex `edge`), with how many of that kind were owned when it was last used, so a newly made one starts keen but one
 * put in a chest and taken out again does not.
 */
export type Edge = { u: number; n: number };
export type Edges = Record<string, Edge>;
export type Stage = "keen" | "worn" | "blunt";

/** Trees' worth of strokes from keen to blunt. Half way, it is worn. */
export const edgeLife = (def: string) => { const t = ITEMS[def]?.tier ?? 0; return t >= 7 ? 100 : t >= 4 ? 70 : 40; };
export const usedOf = (edges: Edges | undefined, def: string, owned: number) => {
  const e = edges?.[def];
  return !e || owned > e.n ? 0 : e.u;
};
export const stageAt = (def: string, used: number): Stage => used >= edgeLife(def) ? "blunt" : used >= edgeLife(def) / 2 ? "worn" : "keen";
/** Seconds a stroke takes, from what the axe takes when worn and what bare hands take. */
export const strokeSeconds = (base: number, bare: number, stage: Stage | null) => stage === "keen" ? base * 0.8 : stage === "blunt" ? bare : base;

/** The axe trees are cut with: the best carried, as in chopSeconds. */
export function choppingAxe(items: readonly Stack[]): string | null {
  let best: string | null = null;
  for (const s of items) if (ITEMS[s.def]?.family === "axe" && (!best || ITEMS[s.def].tier > ITEMS[best].tier)) best = s.def;
  return best;
}
export function useEdge(edges: Edges | undefined, def: string, owned: number): Edges {
  return { ...edges, [def]: { u: Math.min(edgeLife(def), usedOf(edges, def, owned) + 1), n: owned } };
}
export const mendEdge = (edges: Edges | undefined, def: string, owned: number): Edges => ({ ...edges, [def]: { u: 0, n: owned } });

/** What the wheel asks: common ground finds, whatever the axe. Null for anything it does not sharpen. */
export function mendCost(def: string): readonly (readonly [id: string, n: number])[] | null {
  const d = ITEMS[def];
  if (d?.family !== "axe") return null;
  return d.tier >= 4 ? [["mat_stone", 3], ["mat_fibre", 1]] : [["mat_flint", 1], ["mat_fibre", 1]];
}
export const mendShort = (def: string, count: (id: string) => number) => (mendCost(def) ?? []).filter(([id, n]) => count(id) < n);
const list = (cost: readonly (readonly [string, number])[]) => cost.map(([id, n]) => `${n} ${ITEMS[id].name}`).join(", ");
/** Short enough for the prompt's one line. */
export function mendLabel(def: string, count: (id: string) => number) {
  const short = mendShort(def, count);
  return short.length ? `Wheel needs ${list(short)}` : `Sharpen: ${list(mendCost(def)!)}`;
}

/** The wheel on a bench, in the bench's own space: its axle, and the clear end where crafting is done. */
export const WHEEL = { x: 0.34, y: 1.309, radius: 0.285, craft: -0.42, seconds: 1.8, reach: 0.6 } as const;
export function alongBench(p: Piece, x: number) {
  const at = piecePoint(p), yaw = p.turn * Math.PI / 2;
  return { x: at.x + Math.cos(yaw) * x, z: at.z - Math.sin(yaw) * x };
}
