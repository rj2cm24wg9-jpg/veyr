/**
 * Where the pick went in. A seam is opened on the side it is first struck from and keeps that wound until it returns:
 * the nearest ore falls first, the cracks run out from it, and the ore sprouts again from that side first.
 */
import { LUMPS } from "./seam-state.ts";

export type Point = [number, number, number];
/** The height a pick lands at, in metres, on a rock tall enough: at the shoulder, so it shows over the one swinging. */
const SWING = 1.6;

const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * The corner of the rock a blow from `from` lands nearest: a corner, so the hollow always has something to push in.
 * `from` is in the rock's own space. A rock set in a wall can only be struck on its open side, +z.
 */
export function woundAt(corners: Point[], from: Point, inWall: boolean): Point {
  const z = inWall ? Math.max(from[2], Math.abs(from[0]) * 0.8, 0.01) : from[2], far = Math.hypot(from[0], z) || 1;
  const top = Math.max(...corners.map((c) => c[1])), y = Math.min(SWING, top * 0.55);
  const dir = [from[0] / far, (far > 0.01 ? z : 1) / far];
  let best = corners[0], score = -Infinity;
  for (const c of corners) {
    // out toward the striker, level with the swing, not off to one side
    const s = c[0] * dir[0] + c[2] * dir[1] - 1.1 * Math.abs(c[1] - y) - 0.9 * Math.abs(c[0] * dir[1] - c[2] * dir[0]);
    if (s > score) { score = s; best = c; }
  }
  return best;
}

/** Each lump's turn, 1 to 8: the lump nearest the wound is 8, and falls first. */
export function lumpTurns(lumps: Point[], wound: Point): number[] {
  const far = lumps.map((_, i) => i).sort((a, b) => apart(lumps[b], wound) - apart(lumps[a], wound) || a - b);
  const turns = new Array<number>(LUMPS);
  far.forEach((lump, i) => { turns[lump] = i + 1; });
  return turns;
}

/** Eight turns in two numbers a shader can carry exactly: three bits each, four to a number. */
export const packTurns = (turns: number[]): [number, number] =>
  [0, 4].map((at) => turns.slice(at, at + 4).reduce((n, t, i) => n + (t - 1) * 8 ** i, 0)) as [number, number];

/** How many pieces a rock comes apart in. */
export const CHUNKS = 14;

/** Shares facets out among chunks, neighbours together; gives each facet the middle of its chunk. */
export function chunks(facets: Point[]): Point[] {
  // seeds as far from one another as they can be, so the chunks come out of a size
  const seeds = [facets[0]];
  while (seeds.length < Math.min(CHUNKS, facets.length)) {
    const room = facets.map((f) => Math.min(...seeds.map((s) => apart(f, s))));
    seeds.push(facets[room.indexOf(Math.max(...room))]);
  }
  const of = facets.map((f) => { const d = seeds.map((s) => apart(f, s)); return d.indexOf(Math.min(...d)); });
  const middles = seeds.map((_, i) => {
    const own = facets.filter((_, f) => of[f] === i);
    return [0, 1, 2].map((c) => own.reduce((t, f) => t + f[c], 0) / own.length) as Point;
  });
  return of.map((i) => middles[i]);
}
