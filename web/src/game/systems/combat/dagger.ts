/**
 * Dagger moveset, quickstep and backstab (CB-09, gameplay design §13.3 and §6.2).
 *
 * "Commit to closeness; reposition for backstabs; quickstep instead of roll." Pure data and rules.
 * `Game.ts` reads it only for the dagger family behind `veyrmarch.ff.cb09`, on by default since it was
 * accepted; "0" on a device brings back the old shared chain unchanged.
 *
 * - Values are multipliers on the weapon's own numbers (damage, stamina, `range`), so weapon stats
 *   in `items.ts` are untouched. `reach` is added to the weapon's `range` (metres); `arc` is the
 *   half-angle of the hit cone (radians).
 * - Timings (`TEMPO`) are the action lengths in seconds; hit moments and sounds still come from the
 *   clip markers (`engine/anim/markers.ts`).
 * - `SWORD_REF` is the sword's chain as it plays today (0.38 / 0.38 / 0.5 s, a 1.2 finisher), the
 *   yardstick of the "DPS within ±12% of the sword" acceptance.
 */
import type { AttackDef, Moveset } from "./types.ts";

export const DAGGER: Moveset = {
  // short, fast, narrow: two quick cuts and a lunging stab; a heavy that is a committed thrust
  light: [
    { clip: "light1", stamina: 1, dmgMul: 1.25, poise: 1, reach: 0.4, arc: 1.0 },
    { clip: "light2", stamina: 1, dmgMul: 1.25, poise: 1, reach: 0.4, arc: 1.0 },
    { clip: "light3", stamina: 1, dmgMul: 1.55, poise: 1, reach: 0.55, arc: 0.8 },
  ],
  heavy: { clip: "heavy", stamina: 1, dmgMul: 1.25, poise: 2, reach: 0.65, arc: 0.9 },
  special: "quickstep",
};

/** Seconds each dagger attack lasts, and the pause before the next light may chain. */
export const TEMPO = { light: [0.31, 0.31, 0.41] as [number, number, number], heavy: 0.51, gap: 0.45 };

/** The sword's chain as it plays today: the yardstick for the DPS acceptance. */
export const SWORD_REF = {
  light: [{ dmgMul: 1, dur: 0.38 }, { dmgMul: 1, dur: 0.38 }, { dmgMul: 1.2, dur: 0.5 }],
  heavy: { dmgMul: 1, dur: 0.62 },
  gap: 0.45,
};

/** A blow from behind a foe that has not turned on you hits this many times as hard (replaces the ×1.25 opening). */
export const BACKSTAB_MUL = 2;

/** The multiplier an opening gives: ×2.0 for a dagger backstab, else the usual ×1.25. */
export const openingMul = (family: string, word: string) => (family === "dagger" && word === "Backstab" ? BACKSTAB_MUL : 1.25);

/** Quickstep: the dagger's dodge. A shorter, cheaper step than the roll. */
export const QUICKSTEP = { duration: 0.34, iframe: 0.24, staminaMul: 0.6 };

/** Attack def for a light step (1..3) or the heavy. */
export function daggerAttack(slot: "light1" | "light2" | "light3" | "heavy"): AttackDef {
  return slot === "heavy" ? DAGGER.heavy : DAGGER.light[Number(slot.slice(5)) - 1];
}

export function daggerDuration(slot: "light1" | "light2" | "light3" | "heavy"): number {
  return slot === "heavy" ? TEMPO.heavy : TEMPO.light[Number(slot.slice(5)) - 1];
}

type Weapon = { damage: number; stamLight: number; stamHeavy: number };
const reset = (gap: number) => gap * 0.25;

/** A bot on a dummy, the light chain looped without misses: damage and stamina per second. */
export function daggerLightDps(w: Weapon) {
  let dmg = 0, stam = 0, t = 0;
  for (let i = 0; i < 3; i++) {
    dmg += w.damage * DAGGER.light[i].dmgMul;
    stam += Math.round(w.stamLight * 1.4 + 2);
    t += TEMPO.light[i] + reset(TEMPO.gap);
  }
  return { dps: dmg / t, stamPerSec: stam / t };
}

export function swordLightDps(w: Weapon) {
  let dmg = 0, stam = 0, t = 0;
  for (const a of SWORD_REF.light) {
    dmg += w.damage * a.dmgMul;
    stam += Math.round(w.stamLight * 1.4 + 2);
    t += a.dur + reset(SWORD_REF.gap);
  }
  return { dps: dmg / t, stamPerSec: stam / t };
}

export function daggerHeavyDps(w: Weapon) {
  return (w.damage * 1.6 * DAGGER.heavy.dmgMul) / (TEMPO.heavy + reset(TEMPO.gap));
}
export function swordHeavyDps(w: Weapon) {
  return (w.damage * 1.6 * SWORD_REF.heavy.dmgMul) / (SWORD_REF.heavy.dur + reset(SWORD_REF.gap));
}
