/**
 * Bow shots (archer pathway). Pure data, read by `Game.ts` `resolveSwing` whenever the equipped
 * main-hand weapon is of family "bow" (no flag: no bow existed before this, so nothing old changes).
 *
 * - A bow's own `range` in `items.ts` is its effective draw distance; `reach` here adds to it.
 * - `arc` is the half-angle of the cone in radians. Shots are a narrow line (about 12° for a quick
 *   loose and 8° at full draw), not a sweep, so range costs you aim.
 * - ARCHERY-02: an arrow stops in the first foe in its line; a full draw drives on through one more.
 *   Damage still lands on the frame of the shot (so crits, openings and marks are unchanged); what flies
 *   is the arrow you see, at ARROW_SPEED, to where it struck or to the end of the bow's reach.
 */
import type { AttackDef, Moveset } from "./types.ts";

export const BOW: Moveset = {
  light: [
    { clip: "light1", stamina: 1, dmgMul: 1, poise: 2, reach: 0, arc: 0.22 },
    { clip: "light2", stamina: 1, dmgMul: 1, poise: 2, reach: 0, arc: 0.22 },
    { clip: "light3", stamina: 1, dmgMul: 1.1, poise: 2, reach: 0, arc: 0.22 },
  ],
  // a full draw: further, tighter, harder
  heavy: { clip: "heavy", stamina: 1, dmgMul: 1.15, poise: 5, reach: 3, arc: 0.14 },
};

export type BowSlot = "light1" | "light2" | "light3" | "heavy";
export const bowAttack = (slot: BowSlot): AttackDef => (slot === "heavy" ? BOW.heavy : BOW.light[Math.max(0, Math.min(2, Number(slot.slice(5)) - 1))]);

/** How far a shot from this bow carries, for the slot given (weapon range plus the shot's reach). */
export const bowReach = (w: { range: number }, slot: BowSlot): number => w.range + bowAttack(slot).reach;

/** ARCHERY-02: how far an arrow flies per second, for the arrow you see (metres per second). */
export const ARROW_SPEED = 42;

/** How many foes one arrow can strike: a quick loose stops in the first, a full draw goes through to a second. */
export const arrowPierce = (slot: BowSlot): number => (slot === "heavy" ? 2 : 1);

/**
 * The foes an arrow strikes, nearest first, out of everything standing in its line. `d` is the distance to
 * each foe's near edge; ties keep the order they were found in.
 */
export function arrowTargets<T extends { d: number }>(inLine: readonly T[], slot: BowSlot): T[] {
  return inLine
    .map((t, i) => ({ t, i }))
    .sort((a, b) => a.t.d - b.t.d || a.i - b.i)
    .slice(0, arrowPierce(slot))
    .map((e) => e.t);
}

/** Seconds the arrow you see takes to cover `d` metres (never less than one frame at 60 Hz). */
export const arrowFlight = (d: number): number => Math.max(1 / 60, Math.max(0, d) / ARROW_SPEED);
