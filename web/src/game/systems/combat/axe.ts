/**
 * Axe moveset and cleave (CB-10, gameplay design §13.3): "wide arcs beat groups and shields; slower
 * recovery punishes misses". Pure data and rules, read by `Game.ts` and `Mob.takeHit` only behind
 * `veyrmarch.ff.cb10` (off by default; flag off runs the old chain and the old frontal guard).
 *
 * - Values are multipliers on the weapon's own numbers, so item stats in `items.ts` are untouched.
 *   `reach` is added to the weapon's `range`; `arc` is the half-angle of the cone (radians).
 * - Cleave: an axe blow ignores `CLEAVE_PIERCE` (40%) of a foe's frontal guard (a shield's damage
 *   cut), so a light axe swing hurts a shield line as if its guard were weaker.
 * - `SWORD_REF` is the sword's chain as it plays today, the yardstick for "DPS within ±12%".
 */
import type { AttackDef, Moveset } from "./types.ts";

export const AXE: Moveset = {
  // wide: lights sweep the whole front; a heavy that takes in a crowd
  light: [
    { clip: "light1", stamina: 1, dmgMul: 0.88, poise: 3, reach: 0.75, arc: 1.6 },
    { clip: "light2", stamina: 1, dmgMul: 0.88, poise: 3, reach: 0.75, arc: 1.6 },
    { clip: "light3", stamina: 1, dmgMul: 1.08, poise: 4, reach: 0.85, arc: 1.7 },
  ],
  heavy: { clip: "heavy", stamina: 1, dmgMul: 0.88, poise: 6, reach: 1.0, arc: 2.3 },
  special: "cleave",
};

/** Seconds each attack lasts: slower than a sword, with the recovery after a swing the longest part. */
export const TEMPO = { light: [0.43, 0.43, 0.56] as [number, number, number], heavy: 0.7, gap: 0.45 };

/** The sword's chain as it plays today. */
export const SWORD_REF = {
  light: [{ dmgMul: 1, dur: 0.38 }, { dmgMul: 1, dur: 0.38 }, { dmgMul: 1.2, dur: 0.5 }],
  heavy: { dmgMul: 1, dur: 0.62 },
  gap: 0.45,
};

/** Share of a foe's frontal guard a cleaving axe blow ignores. */
export const CLEAVE_PIERCE = 0.4;

/**
 * The damage factor a frontal guard gives after cleave: a guard that cuts a blow to `front` of its
 * damage lets `pierce` of the cut through. Pierce 0 is the plain guard; `front` 1 (no guard) stays 1.
 */
export const guardFactor = (front: number, pierce = 0) => front + (1 - front) * Math.min(1, Math.max(0, pierce));

export type AxeSlot = "light1" | "light2" | "light3" | "heavy";
export const axeAttack = (slot: AxeSlot): AttackDef => (slot === "heavy" ? AXE.heavy : AXE.light[Number(slot.slice(5)) - 1]);
export const axeDuration = (slot: AxeSlot): number => (slot === "heavy" ? TEMPO.heavy : TEMPO.light[Number(slot.slice(5)) - 1]);

type Weapon = { damage: number; stamLight: number; stamHeavy: number };
const reset = (gap: number) => gap * 0.25;

export function axeLightDps(w: Weapon) {
  let dmg = 0, stam = 0, t = 0;
  for (let i = 0; i < 3; i++) {
    dmg += w.damage * AXE.light[i].dmgMul;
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
export const axeHeavyDps = (w: Weapon) => (w.damage * 1.6 * AXE.heavy.dmgMul) / (TEMPO.heavy + reset(TEMPO.gap));
export const swordHeavyDps = (w: Weapon) => (w.damage * 1.6 * SWORD_REF.heavy.dmgMul) / (SWORD_REF.heavy.dur + reset(SWORD_REF.gap));
