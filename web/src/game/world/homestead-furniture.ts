import { lowTier } from "../engine/lowTier.ts";
import { isWall, piecePoint, snapPiece, type Homestead, type Piece } from "../systems/homestead.ts";
import { unpackMarket } from "./hearthfen-market.ts";
import { BENCH_MESH, CHEST_MESH } from "./homestead-furniture-meshes.ts";

/**
 * The homestead's chest and workbench as made furniture (Avramania, CC0: tools/asset-pipeline/homestead_furniture.py).
 * They load with the homestead's chunk (vite.config.ts), apart from Game-*.js.
 */
const MESHES = { chest: CHEST_MESH, bench: BENCH_MESH } as const;
export type Furniture = keyof typeof MESHES;
export const FURNITURE = Object.keys(MESHES) as Furniture[];
export const isFurniture = (kind: string): kind is Furniture => kind in MESHES;
export const furnitureGeometry = (kind: Furniture) => unpackMarket(MESHES[kind], lowTier());
/** The most of one kind that Low draws in full: 16 benches are 15k triangles of its 250k. */
export const MADE_ON_LOW = 16;

/**
 * The morning after. Day is judged by how high the sun stands (the sine of it), which weather cannot dim:
 * night is below the horizon, and day is high enough that a candle is wasted.
 */
export const SUN_UP = 0.1;
export const isDay = (sunHeight: number) => sunHeight > SUN_UP;
/** Dusk or night, from the unit direction to the sun: under the land, or low in the west (-x). */
export const dusky = (sun: { x: number; y: number }) => sun.y < 0 || (sun.x < 0 && sun.y < 0.45);
/**
 * A night slept through: morning arrives seconds after it was dusk or night. The game eases the light to a new hour over
 * a second or two, so the sun never jumps; a dawn watched takes over a minute to climb that far.
 */
export const WAKE_WITHIN = 10;
export function wakeWatch() {
  let darkAt = -Infinity;
  return (sun: { x: number; y: number }, seconds: number) => {
    if (dusky(sun)) darkAt = seconds;
    else if (sun.x > 0 && isDay(sun.y) && seconds - darkAt < WAKE_WITHIN) {
      darkAt = -Infinity;
      return true;
    }
    return false;
  };
}

/** Which side of an outer doorway is indoors: the cell there, when it is floored and roofed and the other is not. */
export function indoorsOf(plot: Homestead, door: Piece) {
  if (door.kind !== "doorway" || !isWall(door.kind)) return null;
  const has = (kind: "floor" | "roof", i: number, j: number) => plot.pieces.some((p) => p.kind === kind && p.i === i && p.j === j);
  const at = piecePoint(door), yaw = door.turn * Math.PI / 2;
  const sides = [1, -1].map((side) => {
    const cell = snapPiece("floor", at.x + Math.sin(yaw) * side, at.z + Math.cos(yaw) * side, 0);
    return { side, i: cell.i, j: cell.j, roofed: has("roof", cell.i, cell.j), floored: has("floor", cell.i, cell.j) };
  });
  const inside = sides.filter((c) => c.roofed);
  return inside.length === 1 && inside[0].floored ? inside[0] : null;
}

/** The bed player's own chest and bench to point out on waking: the nearest of each to where they slept. */
export function morningPieces(plot: Homestead, from: { x: number; z: number }) {
  const far = (p: Piece) => Math.hypot(piecePoint(p).x - from.x, piecePoint(p).z - from.z);
  return FURNITURE.flatMap((kind) => plot.pieces.filter((p) => p.kind === kind).sort((a, b) => far(a) - far(b)).slice(0, 1));
}
