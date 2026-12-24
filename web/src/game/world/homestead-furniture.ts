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

type Box = { w: number; h: number };
/** The home bed's own words over it: what there is still to do with it. */
export const bedWords = (home: boolean, night: boolean, roomed: boolean) => !home ? "Bedroll · make it home" : !roomed ? "Bed · needs a room" : night ? "Bed · sleep till morning" : "Bed · sleep here at night";
/** Every prompt the game offers at a bed (systems/home-interior.ts): while one is up, the plaque is not wanted. */
export const BED_PROMPTS = ["Sleep until morning", "Rest in your own bed", "Home bed · needs a room", "Set home respawn here"];
/** What the game says when a night has been slept through at home (Game.ts). */
export const SLEPT_WORDS = "Morning, under your own roof. Mended.";
/** The night, from the moment it is slept: the view darkens to dusk, holds, lifts, and the morning is named. */
export const NIGHT = { dark: 1.7, card: 2.4, over: 6 };

/**
 * Where on screen a plaque's middle may sit, in pixels: near what it names, but wholly inside the part of the view the
 * HUD leaves clear (under the objective banner, above the action buttons, and in landscape between the hint card and
 * the button column). One that would fall on the first goes above it.
 */
export function cueSpot(x: number, y: number, size: Box, view: Box, taken: { x: number; y: number; w: number }[] = []) {
  const wide = view.w >= view.h;
  const fit = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  const spot = {
    x: fit(x, view.w * (wide ? 0.25 : 0.02) + size.w / 2, view.w * (wide ? 0.82 : 0.98) - size.w / 2),
    y: fit(y, view.h * 0.27 + size.h / 2, view.h * 0.5 - size.h / 2),
  };
  // on one already there: the next clear row, above it first and then below
  const meets = (at: number) => taken.some((t) => Math.abs(spot.x - t.x) < (size.w + t.w) / 2 && Math.abs(at - t.y) < size.h + 2);
  const step = size.h + 3, top = view.h * 0.27 + size.h / 2 - 0.5, low = view.h * 0.5 - size.h / 2 + step;
  const free = [0, -1, 1, -2, 2].map((n) => spot.y + n * step).find((at) => at >= top && at <= low && !meets(at));
  return { x: spot.x, y: free ?? spot.y };
}

/** Whether a solid wall (not a doorway) stands between two places on the ground. */
export function walledOff(plot: Homestead, a: { x: number; z: number }, b: { x: number; z: number }) {
  return plot.pieces.some((p) => {
    if (!isWall(p.kind) || p.kind === "doorway") return false;
    // in the wall's own frame it runs along u and is crossed along v
    const at = piecePoint(p), yaw = p.turn * Math.PI / 2;
    const uv = (q: { x: number; z: number }) => ({ u: (q.x - at.x) * Math.cos(yaw) - (q.z - at.z) * Math.sin(yaw), v: (q.x - at.x) * Math.sin(yaw) + (q.z - at.z) * Math.cos(yaw) });
    const from = uv(a), to = uv(b);
    return from.v * to.v < 0 && Math.abs(from.u + (to.u - from.u) * from.v / (from.v - to.v)) <= 1;
  });
}

/** Whether the place (x, z) is under one's own roof: a floored and roofed cell. */
export function indoorsAt(plot: Homestead, x: number, z: number) {
  const { i, j } = snapPiece("floor", x, z, 0);
  return plot.pieces.some((p) => p.kind === "floor" && p.i === i && p.j === j) && plot.pieces.some((p) => p.kind === "roof" && p.i === i && p.j === j);
}
