/**
 * CB-02 impact feedback, as pure decisions on top of a CB-01 `HitEvent`. It adds no timer and no
 * numbers of its own for *when* a blow lands (that is `hitWindow` / `cues.ts`); it only decides what
 * the blow looks like: which reaction the foe plays, which feedback family (unarmoured, armour,
 * block, parry) the effects/sfx layer should use, how long the local hit-stop runs, and whether a
 * repeat of the same event may play feedback again. It never reads or writes damage.
 */
import { noteBlock, noteParry } from "../../combat/hero-guard.ts";
import { hitFeedback, type HitFeedback } from "./cues.ts";
import type { HitEvent } from "./types.ts";

export type Outcome = "unarmoured" | "armour" | "block" | "parry";
export type Vec2 = { x: number; z: number };

export type Reaction = {
  /** what the foe plays: a flinch (light), an impact (heavy), or nothing (blocked / parried) */
  kind: "none" | "flinch" | "impact";
  /** unit vector, attacker → target, in the ground plane */
  dir: Vec2;
  /** metres the foe is pushed along `dir` (visual only; 0 when blocked, tiny on armour) */
  knock: number;
  /** which feedback family the effects and the existing PR #75 sfx events select */
  outcome: Outcome;
  hitStop: number;
  shake: number;
};

/**
 * What a guard shows when it meets a blow. The parry numbers are the ones `Game.ts` already used
 * (hit-stop 0.12, shake 0.15); a block shows only a faint shake and never freezes the frame.
 */
export function guardFeedback(outcome: "block" | "parry"): { hitStop: number; shake: number } {
  // your own guard only: the third-person hero answers it (combat/stagger.ts)
  if (outcome === "parry") noteParry();
  else noteBlock();
  return guardNumbers(outcome);
}

function guardNumbers(outcome: "block" | "parry") {
  return outcome === "parry" ? { hitStop: 0.12, shake: 0.15 } : { hitStop: 0, shake: 0.03 };
}

/** Longest local hit-stop ever, whatever the blow (s). */
export const HIT_STOP_MAX = 0.12;
export const KNOCK_MAX = 0.6;
/** Armoured foes are pushed at most this fraction of an unarmoured foe. */
export const ARMOUR_KNOCK = 0.2;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
export const clampHitStop = (s: number) => clamp(s, 0, HIT_STOP_MAX);
const isHeavy = (e: HitEvent) => e.attack.endsWith(".heavy");

/**
 * The reaction to one blow. `weight` is the weapon's weight class (1 = a sword; lighter < 1,
 * heavier > 1), `armoured` whether the target's armour absorbs the blow, `outcome` overrides the
 * family for a block or parry. Damage is never read or changed here.
 */
export function reactionFor(e: HitEvent, o: { from: Vec2; to: Vec2; weight?: number; armoured?: boolean; outcome?: "block" | "parry" }): Reaction {
  const dx = o.to.x - o.from.x, dz = o.to.z - o.from.z;
  const len = Math.hypot(dx, dz);
  const dir = len > 1e-6 ? { x: dx / len, z: dz / len } : { x: 0, z: 1 };
  const fb: HitFeedback = hitFeedback(e);
  if (o.outcome) {
    // a blocked or parried blow shows no damage reaction: no flinch, no push, no hit-stop of a hit
    const g = guardNumbers(o.outcome);
    return { kind: "none", dir, knock: 0, outcome: o.outcome, hitStop: clampHitStop(g.hitStop), shake: g.shake };
  }
  const heavy = isHeavy(e);
  const weight = clamp(o.weight ?? 1, 0.5, 2);
  const armoured = !!o.armoured;
  const base = (heavy ? 0.4 : 0.15) * weight;
  const knock = clamp(armoured ? base * ARMOUR_KNOCK : base, 0, KNOCK_MAX);
  return {
    kind: heavy ? "impact" : "flinch",
    dir,
    knock,
    outcome: armoured ? "armour" : "unarmoured",
    hitStop: clampHitStop(fb.hitStop),
    shake: fb.shake,
  };
}

/**
 * Local hit-stop: slows only this client's simulation for `remaining` real seconds. Network and
 * game-clock timing use `realDt`, so it never freezes the world or desyncs multiplayer.
 */
export function hitStopStep(remaining: number, realDt: number): { scale: number; remaining: number } {
  const r = clampHitStop(remaining);
  if (r <= 0 || !(realDt > 0)) return { scale: 1, remaining: 0 };
  return { scale: 0.05, remaining: Math.max(0, r - realDt) };
}

/** Starting a hit-stop while one runs extends it only up to the cap; it never stacks beyond it. */
export const mergeHitStop = (current: number, next: number) => clampHitStop(Math.max(current, next));

/** Lets one blow's feedback play once, however many times the same event is reported. */
export class FeedbackGate {
  private seen = new Map<string, number>();
  private window: number;
  constructor(window = 0.08) {
    this.window = window;
  }
  /** True the first time; false for a repeat of the same attacker/target/attack within `window` s. */
  take(e: HitEvent): boolean {
    const key = `${e.attacker}|${e.target}|${e.attack}`;
    const last = this.seen.get(key);
    if (last !== undefined && Math.abs(e.t - last) <= this.window) return false;
    this.seen.set(key, e.t);
    if (this.seen.size > 64) this.seen.delete(this.seen.keys().next().value as string);
    return true;
  }
}
