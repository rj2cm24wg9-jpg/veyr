/**
 * Greatsword moveset, hyper-armour and shieldless block (CB-11, gameplay design §13.3): "greatswords
 * trade through hits". Pure data and rules, read by `Game.ts` only behind `veyrmarch.ff.cb11`
 * (off by default; flag off runs the old chain, the old flinch and the old block).
 *
 * - Values are multipliers on the weapon's own numbers, so item stats in `items.ts` are untouched.
 *   `reach` is added to the weapon's `range`; `arc` is the half-angle of the cone (radians).
 * - Slow, heavy-hitting lights and a heavy with hyper-armour: from `HYPER_FROM` of the swing the
 *   player is not knocked back and takes `HYPER_DAMAGE` of a blow's damage ("trade through hits").
 * - Shieldless block: with no shield, a greatsword blocks like a half guard, between the bare 0.6
 *   and the shield's 0.3, and costs a little less stamina than a bare block (1.3).
 * - `SWORD_REF` is the sword's chain as it plays today, the yardstick for "DPS within ±12%".
 */
import type { AttackDef, Moveset } from "./types.ts";
import { SWORD_REF } from "./axe.ts";

/** From this fraction of the heavy swing the blade cannot be knocked off its line. */
export const HYPER_FROM = 0.2;
/** Share of a blow's damage taken while hyper-armoured. */
export const HYPER_DAMAGE = 0.75;

export const GREATSWORD: Moveset = {
  // big, slow cuts: every blow is a commitment, and the heavy cannot be interrupted
  light: [
    { clip: "light1", stamina: 1, dmgMul: 1.02, poise: 5, reach: 0.8, arc: 1.4 },
    { clip: "light2", stamina: 1, dmgMul: 1.02, poise: 5, reach: 0.8, arc: 1.4 },
    { clip: "light3", stamina: 1, dmgMul: 1.26, poise: 6, reach: 0.95, arc: 1.5 },
  ],
  heavy: { clip: "heavy", stamina: 1, dmgMul: 1.1, poise: 9, reach: 1.1, arc: 1.9, hyperFrom: HYPER_FROM },
  special: "hyperArmour",
};

/** Seconds each attack lasts: slower than a sword, and the heavy the slowest part. */
export const TEMPO = { light: [0.55, 0.55, 0.72] as [number, number, number], heavy: 0.95, gap: 0.45 };

/** A bare (no shield) block cuts a blow to this share, and costs this many times the blow in stamina. */
export const BARE_BLOCK = { cut: 0.6, stam: 1.3 };
/** A greatsword's shieldless block. */
export const GREAT_BLOCK = { cut: 0.45, stam: 1.1 };

export const blockOf = (family: string, shield: boolean, on: boolean) => (on && family === "greatsword" && !shield ? GREAT_BLOCK : null);

/** Is the swing armoured at this fraction (0..1) of the action? Only a greatsword heavy. */
export const hyperActive = (slot: string, at01: number) => slot === "heavy" && at01 >= HYPER_FROM && at01 <= 1;

export type GsSlot = "light1" | "light2" | "light3" | "heavy";
export const gsAttack = (slot: GsSlot): AttackDef => (slot === "heavy" ? GREATSWORD.heavy : GREATSWORD.light[Number(slot.slice(5)) - 1]);
export const gsDuration = (slot: GsSlot): number => (slot === "heavy" ? TEMPO.heavy : TEMPO.light[Number(slot.slice(5)) - 1]);

type Weapon = { damage: number; stamLight: number; stamHeavy: number };
const reset = (gap: number) => gap * 0.25;

export function gsLightDps(w: Weapon) {
  let dmg = 0, stam = 0, t = 0;
  for (let i = 0; i < 3; i++) {
    dmg += w.damage * GREATSWORD.light[i].dmgMul;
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
export const gsHeavyDps = (w: Weapon) => (w.damage * 1.6 * GREATSWORD.heavy.dmgMul) / (TEMPO.heavy + reset(TEMPO.gap));
export const swordHeavyDps = (w: Weapon) => (w.damage * 1.6 * SWORD_REF.heavy.dmgMul) / (SWORD_REF.heavy.dur + reset(SWORD_REF.gap));
