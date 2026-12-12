/**
 * Hit feel by weapon family (CB-07, gameplay design §6.5): hit-stop, camera shake and a haptic
 * pulse that differ by what you swing. Pure; `Game.ts` applies it inside the existing impact gate
 * (`impactGate.take`) and still clamps hit-stop, so the CB-02 limits cannot be bypassed.
 *
 * Gated by `veyrmarch.ff.feel` (off by default: the uniform hit-stop and shake of CB-02 apply).
 * Damage is never an input or an output.
 *
 * Settings it honours: `shakeScale` 0..1 (0 = no camera shake) and `haptics` (false = no pulse).
 */
import type { HitEvent } from "./types.ts";
import { HIT_STOP_MAX } from "./impact.ts";

/** Hit-stop in seconds for a light blow, by weapon family (§6.5: dagger 40 ms, sword 55, axe and mace 75, greatsword 95). */
export const FAMILY_HIT_STOP: Record<string, number> = {
  dagger: 0.04, sword: 0.055, spear: 0.055, axe: 0.075, mace: 0.075, greatsword: 0.095, fists: 0.04, pick: 0.055,
};
const DEFAULT_STOP = 0.055;
/** A critical blow holds the frame this much longer. */
export const CRIT_STOP = 0.025;
/** A heavy blow holds the frame this many times as long as a light one (CB-02's 0.09 against 0.055). */
export const HEAVY_STOP_MUL = 0.09 / 0.055;
/** Shake is scaled by hit-stop against a sword light's, and never above this. */
export const SHAKE_CAP = 0.3;

export type Feel = {
  /** seconds the frame holds, already within the CB-02 limit */
  hitStop: number;
  /** camera shake amount, 0 when the player's shake setting is 0% */
  shake: number;
  /** milliseconds of vibration, 0 when haptics are off */
  haptic: number;
};

const familyOf = (e: HitEvent) => e.attack.slice(0, e.attack.indexOf("."));
const slotOf = (e: HitEvent) => e.attack.slice(e.attack.indexOf(".") + 1);

export function feelFor(e: HitEvent, o: { crit?: boolean; shakeScale?: number; haptics?: boolean; baseShake?: number } = {}): Feel {
  const heavy = slotOf(e) === "heavy";
  let stop = FAMILY_HIT_STOP[familyOf(e)] ?? DEFAULT_STOP;
  if (heavy) stop *= HEAVY_STOP_MUL;
  if (o.crit) stop += CRIT_STOP;
  stop = Math.min(HIT_STOP_MAX, Math.max(0, stop));
  const base = o.baseShake ?? (heavy ? 0.22 : 0.1);
  const scale = Math.min(1, Math.max(0, o.shakeScale ?? 1));
  const shake = Math.min(SHAKE_CAP, base * (stop / (heavy ? DEFAULT_STOP * HEAVY_STOP_MUL : DEFAULT_STOP))) * scale;
  return { hitStop: stop, shake, haptic: o.haptics === false ? 0 : Math.round(12 + stop * 400) };
}
