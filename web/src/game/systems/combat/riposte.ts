/**
 * Parry → riposte and guard break (CB-04).
 *
 * A parry (the existing 0.22 s window plus Still Hand) opens a 0.8 s riposte: the next light blow
 * is a riposte, ×2 with a sword and ×1.6 with anything else. A guard broken at 0 stamina staggers
 * the player for 0.9 s. Rules only: `Game.ts` owns the timestamp, gated by
 * `veyrmarch.ff.riposte`, on by default since it was accepted (set it to "0" for the old rule, a riposte only for Finlay's Longsword or the Riposte
 * talent, applies unchanged).
 *
 * Boss parries are validated server-side later (MP-32); this module is the client rule only.
 */

import { heroGuard } from "../../combat/hero-guard.ts";

/** Seconds a parry leaves the riposte open. */
export const RIPOSTE_WINDOW = 0.8;
/** Seconds the player reels when the guard breaks at 0 stamina. */
export const GUARD_BREAK_STAGGER = 0.9;

/** Riposte multiplier on the next light blow: ×2 for a sword, ×1.6 for every other family. */
export function riposteMul(family: string): number {
  return family === "sword" ? 2 : 1.6;
}

/** The moment a parry at `now` leaves the riposte open until. */
export function openRiposte(now: number): number {
  return now + RIPOSTE_WINDOW;
}

/** Whether a riposte opened until `until` is still open at `now`. */
export function riposteOpen(until: number, now: number): boolean {
  return now < until;
}

/**
 * The multiplier a blow gets: the riposte's for a light blow inside the window, otherwise 1.
 * A heavy blow neither gets nor spends the riposte (it is for "the next light").
 */
export function riposteFor(until: number, now: number, family: string, heavy: boolean): number {
  // Game.ts asks once for each swing of yours, before its blows land: hitFeedback (cues.ts) shows a riposte by it
  return (heroGuard.swing = !heavy && riposteOpen(until, now) ? riposteMul(family) : 1);
}

/** Whether blocking a blow has just broken the guard: stamina spent to 0 or below. */
export function guardBroken(stamAfter: number): boolean {
  return stamAfter <= 0;
}
