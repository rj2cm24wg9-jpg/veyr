/**
 * Charged and running attacks (CB-13, gameplay design §13.3): "per family; sprint + light = running
 * attack". Pure data and rules, read by `Game.ts` only behind `veyrmarch.ff.cb13` (off by default;
 * flag off keeps the plain heavy on any hold and a plain light while sprinting).
 *
 * - Running attack: a light struck while sprinting. Sword lunge, dagger slide stab, spear vault thrust
 *   and greatsword leaping slam; axes and maces have none (§13.3). A forward `lunge` carries the blow.
 * - Charged attack: a heavy released after a full `CHARGE_FULL` hold. Sword rising cut, axe spinning
 *   cleave, mace ground slam and greatsword charged sweep; daggers have none (they quickstep) and the
 *   spear's brace is a different mechanic that is not built here. The sword's rising cut does not
 *   launch foes and the mace's slam is a ring blow with the existing heavy-mace stagger.
 * - Values are multipliers on the weapon's own numbers, so item stats in `items.ts` are untouched. A
 *   charged blow is struck as a heavy (so the server prices it as one, see PR notes). `reach` is added
 *   to the weapon's `range`; `arc` is the half-angle of the cone (radians).
 * - DPS: each blow's multiplier is tuned so its damage per second (a charge counts its hold) sits
 *   within ±12% of the same-tier sword's own running or charged blow.
 */
import type { AttackDef } from "./types.ts";

/** Seconds a heavy must be held before its release is a charged attack (a shorter hold is the plain heavy). */
export const CHARGE_FULL = 1.0;
/** Sprint speed (m/s) from which a light is a running attack: the sprint must be real, not a tap of Shift. */
export const RUN_MIN_SPEED = 5.0;

export type SpecialKind = "run" | "charged";
export type SpecialDef = AttackDef & { name: string; dur: number; lunge: number };

const mk = (name: string, clip: string, dur: number, lunge: number, o: Omit<AttackDef, "clip" | "stamina">): SpecialDef =>
  ({ name, clip, dur, lunge, stamina: 1.1, ...o });

export const SPECIALS: Record<string, Partial<Record<SpecialKind, SpecialDef>>> = {
  sword: {
    run: mk("Lunge", "light1", 0.45, 2.2, { dmgMul: 1.15, poise: 3, reach: 1.0, arc: 0.7 }),
    charged: mk("Rising cut", "heavy", 0.7, 1.5, { dmgMul: 1.9, poise: 7, reach: 0.9, arc: 1.4 }),
  },
  dagger: {
    run: mk("Slide stab", "light1", 0.4, 2.4, { dmgMul: 1.42, poise: 2, reach: 0.8, arc: 0.6 }),
  },
  axe: {
    charged: mk("Spinning cleave", "heavy", 0.85, 0.5, { dmgMul: 1.76, poise: 8, reach: 0.8, arc: Math.PI }),
  },
  mace: {
    charged: mk("Ground slam", "heavy", 0.9, 0.5, { dmgMul: 2.1, poise: 12, reach: 0.6, arc: Math.PI }),
  },
  spear: {
    run: mk("Vault thrust", "light1", 0.5, 2.0, { dmgMul: 1.31, poise: 3, reach: 1.4, arc: 0.6 }),
  },
  greatsword: {
    run: mk("Leaping slam", "light1", 0.8, 2.2, { dmgMul: 1.36, poise: 9, reach: 0.9, arc: 1.6 }),
    charged: mk("Charged sweep", "heavy", 0.95, 1.0, { dmgMul: 1.61, poise: 11, reach: 1.0, arc: 2.6 }),
  },
};

export const specialOf = (family: string, kind: SpecialKind): SpecialDef | undefined => SPECIALS[family]?.[kind];

/** Which special a swing is, if any: a full-held heavy is charged; a light struck at sprint speed runs. */
export function specialFor(family: string, heavy: boolean, holdT: number, sprinting: boolean, speed: number): SpecialKind | undefined {
  const kind: SpecialKind | undefined = heavy ? (holdT >= CHARGE_FULL ? "charged" : undefined) : sprinting && speed >= RUN_MIN_SPEED ? "run" : undefined;
  return kind && specialOf(family, kind) ? kind : undefined;
}

type Weapon = { damage: number };
const reset = 0.45 * 0.25;
/** The sword's own blows are the yardstick (§13.3): its light chain, its running lunge and its charged rising cut. */
export const swordLightDps = (w: Weapon) => (w.damage * (1 + 1 + 1.2)) / (0.38 + 0.38 + 0.5 + 3 * reset);
/** A running blow is one swing: its damage over its time and the reset before the next. */
export const runDps = (family: string, w: Weapon) => { const d = SPECIALS[family].run!; return (w.damage * d.dmgMul) / (d.dur + reset); };
/** A charged blow is a heavy (x1.6) after the full hold. */
export const chargedDps = (family: string, w: Weapon) => { const d = SPECIALS[family].charged!; return (w.damage * 1.6 * d.dmgMul) / (CHARGE_FULL + d.dur + reset); };
