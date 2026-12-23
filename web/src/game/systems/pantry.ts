import { BASE_RECIPES } from "../data/items.ts";
import { type Homestead, type Piece, type Stock, pieceKey } from "./homestead.ts";

/**
 * HOME-02: the pantry shelf. Meat and marigold are put up at its crock as jars of potted meat, the jars stand on the
 * shelf where anyone can count them, and whoever comes by takes one or eats it there. In single player a shelf is one
 * more homestead piece; in an online world it belongs to the world (vm_pantry in server/schema.sql, same rules).
 */
export const PANTRY = "pantry";
export const PRESERVE = "cons_home_preserve";
/** jars one shelf holds; the realm's own check on vm_pantries.jars is the same number */
export const PANTRY_JARS = 12;
export const preserveRecipe = BASE_RECIPES.find((r) => r.out === PRESERVE)!;

/** Tops of the three jar shelves (scripts/blender/pantry.py SHELVES). */
export const PANTRY_SHELVES = [0.66, 1.05, 1.44] as const;
/** Where jar `n` stands, from the piece's middle: the shelf at eye height fills first, then the one below, then the top. */
export function jarSpot(n: number) {
  const shelf = [1, 0, 2][Math.floor(n / 4) % 3];
  return { x: -0.45 + (n % 4) * 0.3, y: PANTRY_SHELVES[shelf], z: 0.02 + (n % 2) * 0.05 };
}

export const jarsOn = (plot: Homestead, key: string) => Math.min(PANTRY_JARS, plot.chests[key]?.find((s) => s.id === PRESERVE)?.n ?? 0);
export const jarStock = (jars: number): Stock[] => (jars > 0 ? [{ id: PRESERVE, n: jars }] : []);

/** What stops a batch being put up now, or null. */
export function cookIssue(count: (id: string) => number) {
  return preserveRecipe.inputs.some(({ id, n }) => count(id) < n) ? "Not enough to put up a batch." : null;
}

// ---- the shelves of an online world, as vm_pantry_list answers

export type PantryJson = { id: string; i: number; j: number; turn: number; x: number; z: number; jars: number; mine: boolean; by: string };

/** The world's shelves in the shape the homestead's view, prompts and panel already read. */
export function pantryPlot(list: readonly PantryJson[]) {
  const plot: Homestead = { pieces: [], chests: {}, bed: null };
  const at = new Map<string, PantryJson>();
  for (const p of list) {
    const piece: Piece = { kind: PANTRY, i: p.i, j: p.j, turn: p.turn, x: p.x, z: p.z };
    const key = pieceKey(piece);
    plot.pieces.push(piece);
    plot.chests[key] = jarStock(p.jars);
    at.set(key, p);
  }
  return { plot, at };
}
