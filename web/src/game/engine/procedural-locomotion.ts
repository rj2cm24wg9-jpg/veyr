/**
 * Small Veyrmarch adapter inspired by three-procedural-locomotion's phase gait.
 * The upstream controller is deliberately not bundled: this keeps our existing
 * lightweight Poser API and avoids a second ground/collision system.
 *
 * GX-D02 (licence-free slice): everything here is pure arithmetic, no animation files and no
 * mocap. It adds, on top of the phase gait,
 *   - `strideAmp`   foot planting: thigh swing sized so a stance foot travels at body speed;
 *   - `stepGait`    start / stop / turn blending (lean into acceleration, brake settle, bank);
 *   - `swingKeys`   attack keys retimed so the strike peak lands on the combat data's hit moment.
 */

/** Steps per second at a ground speed (m/s). One step is half a phase cycle (π of phase). */
export function gaitCadence(speed: number, sprint: boolean): number {
  const walk = Math.min(1, Math.max(0, speed / 1.7));
  const run = Math.min(1, Math.max(0, (speed - 1.7) / 1.4));
  return 1.65 + walk * 0.8 + run * 1.3 + (sprint ? 0.35 : 0);
}

export function advanceHumanGait(phase: number, speed: number, sprint: boolean, dt: number): number {
  if (!(speed >= 0.05) || !(dt > 0)) return phase;
  return phase + dt * gaitCadence(speed, sprint) * Math.PI;
}

/** Hip to foot bone of the realistic human rig: thigh 0.04 + shin 0.44 + ankle 0.443. */
export const LEG_LENGTH = 0.92;

/**
 * Foot planting. A step is `speed / cadence` metres; a leg of length L swinging ±A about the hip
 * puts its foot 2·L·sin(A) apart front to back, so A = asin(step / 2L) keeps the stance foot
 * from sliding. Fades out below walking pace, where the old fixed amplitude still reads better.
 */
export function strideAmp(speed: number, sprint: boolean, leg = LEG_LENGTH): number {
  if (!(speed >= 0.05)) return 0;
  const step = speed / gaitCadence(speed, sprint);
  const a = Math.asin(Math.min(0.9, step / (2 * leg)));
  return Math.min(0.75, a) * Math.min(1, speed / 1.2);
}

export type GaitState = { speed: number; yaw: number; lean: number; bank: number; brake: number; primed: boolean };
export const newGait = (): GaitState => ({ speed: 0, yaw: 0, lean: 0, bank: 0, brake: 0, primed: false });

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Start, stop and turn blending, advanced once per frame.
 *   lean   + while speeding up (push off), - while slowing (sit back);
 *   brake  0..1 kick on a hard stop that decays over ~0.3 s (feet plant, hips settle);
 *   bank   sideways roll into a turn, scaled by speed.
 */
export function stepGait(s: GaitState, speed: number, yaw: number, dt: number): GaitState {
  // a non-finite frame leaves the state untouched: lean/bank/brake are stateful,
  // so one NaN would otherwise poison every later frame
  if (!(dt > 0) || !Number.isFinite(speed) || !Number.isFinite(yaw)) return s;
  if (!s.primed) {
    s.speed = speed;
    s.yaw = yaw;
    s.primed = true;
    return s;
  }
  const accel = (speed - s.speed) / dt;
  const turn = Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)) / dt;
  const f = 1 - Math.exp(-dt * 12);
  s.lean += (clamp(accel * 0.012, -0.12, 0.14) - s.lean) * f;
  s.bank += (clamp(-turn * 0.03 * Math.min(1, speed / 3), -0.18, 0.18) - s.bank) * f;
  if (s.speed > 1.5 && accel < -20) s.brake = Math.max(s.brake, clamp(-accel / 60, 0, 1));
  else s.brake = Math.max(0, s.brake - dt / 0.3);
  s.speed = speed;
  s.yaw = yaw;
  return s;
}

const ease = (x: number) => x * x * (3 - 2 * x);

/**
 * Two-key attack timing. Without `hitAt` this is the original fixed-split curve. With it (the
 * action's fraction at which the blow resolves, from `engine/anim/markers.ts`) the wind-up
 * takes 70% of the run-up and the strike key reaches 1 exactly at `hitAt`, so the blade is
 * where the damage is; `r` is the recovery that follows.
 */
export function swingKeys(at: number, split: number, hitAt?: number): { w: number; s: number; r: number } {
  if (hitAt === undefined || !(hitAt > 0.05 && hitAt < 0.95)) {
    if (at < split) return { w: ease(at / split), s: 0, r: 0 };
    const s = (at - split) / (1 - split);
    return { w: 1, s: ease(Math.min(1, s * 1.6)), r: Math.max(0, (s - 0.6) / 0.4) };
  }
  const wind = hitAt * 0.7;
  if (at < wind) return { w: ease(at / wind), s: 0, r: 0 };
  if (at < hitAt) return { w: 1, s: ease((at - wind) / (hitAt - wind)), r: 0 };
  return { w: 1, s: 1, r: ease(clamp((at - hitAt - 0.1) / Math.max(0.05, 0.9 - hitAt), 0, 1)) };
}
