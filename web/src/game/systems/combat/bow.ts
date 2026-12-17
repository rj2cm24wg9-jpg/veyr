/**
 * Bow shots (archer pathway). Pure data, read by `Game.ts` `resolveSwing` whenever the equipped
 * main-hand weapon is of family "bow" (no flag: no bow existed before this, so nothing old changes).
 *
 * - A bow's own `range` in `items.ts` is its effective draw distance; `reach` here adds to it.
 * - `arc` is the half-angle of the cone in radians. Shots are a narrow line (about 12° for a quick
 *   loose and 8° at full draw), not a sweep, so range costs you aim.
 * - Arrows are not simulated as projectiles yet: a shot lands on everything in that line at once.
 *   Separate projectile flight is follow-up work and changes none of these numbers.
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
