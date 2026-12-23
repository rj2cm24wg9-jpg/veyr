/**
 * Combat consumers of the CB-00 contract. `Game.ts` still resolves swings itself (T-02 moves that
 * here later); what it does with a connecting blow, when the trail draws, when a swing sounds and
 * when a foot falls are answered here, from `HitEvent` (`./types.ts`) and the timing accessors in
 * `engine/anim/markers.ts`. Nothing in this file holds a timing number of its own.
 *
 * - `swingHit` builds the `HitEvent` for one connecting blow (damage before armour).
 * - `hitFeedback` turns a `HitEvent` into what effects and audio show: sparks, floater, hit-stop,
 *   shake. The numbers are the ones `Game.ts` used inline before CB-00, so nothing looks different.
 * - `trailOn`, `cuesDue` and `stepsCrossed` read the clip's markers for the trail, sounds and steps.
 */
import { sfxAt, steps, stride, trail, type SfxCue } from "../../engine/anim/markers.ts";
import { noteLanded } from "../../combat/hero-guard.ts";
import { attackId, type AttackId, type AttackSlot, type HitEvent, type Vec3 } from "./types.ts";

export type SwingSlot = Extract<AttackSlot, "light1" | "light2" | "light3" | "heavy">;
export const isSwing = (action: string): action is SwingSlot => action === "light1" || action === "light2" || action === "light3" || action === "heavy";

/** The `HitEvent` for one blow that connected. Poise is 0 until CB-03 gives attacks poise damage. */
export function swingHit(o: { attacker: string; target: string; family: string; slot: SwingSlot; t: number; at: Vec3; dmg: number; poise?: number }): HitEvent {
  return { attacker: o.attacker, target: o.target, attack: attackId(o.family, o.slot), t: Math.max(0, o.t), at: { ...o.at }, poise: Math.max(0, o.poise ?? 0), dmg: Math.max(0, o.dmg) };
}

const slotOf = (id: AttackId) => id.slice(id.indexOf(".") + 1) as AttackSlot;

export type HitFeedback = {
  /** contact sparks: count, speed */
  sparks: [number, number];
  /** the number's style: a heavy, a combo finisher, a crit or an opening reads as "crit" */
  floater: "crit" | "dmg";
  /** extra burst for a crit or an opening: count, colour */
  burst: [number, number] | null;
  /** seconds the frame holds after a swing that connected */
  hitStop: number;
  shake: number;
};

/** What effects and audio show for a connecting blow of yours. CB-04: a riposte that lands bursts amber and holds the frame longest. */
export function hitFeedback(e: HitEvent, o: { crit?: boolean; open?: boolean } = {}): HitFeedback {
  const slot = slotOf(e.attack);
  const heavy = slot === "heavy";
  const finisher = slot === "light3";
  if (noteLanded()) return { sparks: [16, 7], floater: "crit", burst: [26, 0xffa62e], hitStop: 0.12, shake: 0.26 };
  return {
    sparks: heavy ? [14, 6] : [8, 4],
    floater: heavy || finisher || o.crit || o.open ? "crit" : "dmg",
    burst: o.crit ? [16, 0xfff2a0] : o.open ? [10, 0xffb070] : null,
    hitStop: heavy ? 0.09 : 0.055,
    shake: heavy ? 0.22 : 0.1,
  };
}

/** Whether the swing trail draws at fraction `f` of an action (null clip windows never draw). */
export function trailOn(clip: string, f: number, armed = true): boolean {
  const s = trail(clip, armed);
  return !!s && f > s.from && f < s.to;
}

/**
 * The clip's sound cues whose time falls in (prev, next] of the action, plus those at 0 when the
 * action has just begun (prev < 0). Call once per frame with last frame's fraction as `prev`.
 */
export function cuesDue(clip: string, prev: number, next: number, armed = true): SfxCue[] {
  return sfxAt(clip, armed).filter((c) => (c.at === 0 ? prev < 0 : c.at > prev && c.at <= next));
}

/** Metres per footfall for the gait (`sprint` or `run`), from the markers. */
export const strideFor = (sprint: boolean) => stride(sprint ? "sprint" : "run") ?? (sprint ? 1.6 : 1.15);

/**
 * Which footfall of the walk the cycle is on, `loops` loops in (1 = one full loop). It goes up by
 * one each time the cycle passes one of the gait's step markers; a footstep sounds when it changes.
 * With today's markers ([0, 0.5]) it changes exactly where `floor(2 * loops)` did before CB-00.
 */
export function stepIndex(loops: number, sprint: boolean): number {
  const marks = steps(sprint ? "sprint" : "run");
  if (!marks.length) return 0;
  const whole = Math.floor(loops);
  const f = loops - whole;
  return whole * marks.length + marks.filter((m) => m <= f).length;
}
