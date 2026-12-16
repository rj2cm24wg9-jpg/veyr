/**
 * Directional hit reactions (CB-05): a foe flinches away from where it was struck. Procedural
 * additive offsets (a lean of the whole body, decaying) laid over whatever pose the foe is in,
 * until real directional clips arrive (the models carry one `Hit_A`).
 *
 * Pure. `play/mobs.ts` stores the side and the age of the last blow and applies `reactOffset` to
 * the rig group's pitch and roll each frame behind `veyrmarch.ff.reacts` (off by default).
 * Damage, stagger and AI are never inputs or outputs here.
 *
 * Geometry (the game's convention): a foe at yaw `y` faces (sin y, cos y); its left is
 * (cos y, -sin y). Pitch about local X: negative leans back. Roll about local Z: positive leans
 * toward the foe's right (-x).
 */

export type ReactSide = "front" | "back" | "left" | "right";

/** Which side of a foe a blow came from. Ties between front/back and left/right go to front/left. */
export function reactSide(foe: { x: number; z: number; yaw: number }, from: { x: number; z: number }): ReactSide {
  const dx = from.x - foe.x, dz = from.z - foe.z;
  const f = dx * Math.sin(foe.yaw) + dz * Math.cos(foe.yaw);
  const l = dx * Math.cos(foe.yaw) - dz * Math.sin(foe.yaw);
  return Math.abs(f) >= Math.abs(l) ? (f >= 0 ? "front" : "back") : l >= 0 ? "left" : "right";
}

export const REACT_LIGHT = 0.18;
export const REACT_HEAVY = 0.34;
/** Seconds a flinch lasts; a foe that staggers reels longer. */
export const REACT_TIME = 0.3;
export const REACT_STAGGER_TIME = 0.5;
/** Never lean further than this (radians), whatever the multiplier. */
export const REACT_MAX = 0.45;

/** 0..1 over the flinch: a quick rise, then a squared fall to nothing. */
export function reactEnvelope(t: number, dur = REACT_TIME): number {
  if (!(t >= 0) || t >= dur) return 0;
  const rise = 0.05;
  if (t < rise) return t / rise;
  const k = 1 - (t - rise) / (dur - rise);
  return k * k;
}

/** The body lean `t` seconds after a blow from `side`: `pitch` about local X, `roll` about local Z, in radians. */
export function reactOffset(side: ReactSide, t: number, o: { heavy?: boolean; staggered?: boolean } = {}): { pitch: number; roll: number } {
  const dur = o.staggered ? REACT_STAGGER_TIME : REACT_TIME;
  const a = Math.min(REACT_MAX, (o.heavy ? REACT_HEAVY : REACT_LIGHT) * (o.staggered ? 1.3 : 1)) * reactEnvelope(t, dur);
  switch (side) {
    case "front": return { pitch: -a, roll: 0 };
    case "back": return { pitch: a, roll: 0 };
    case "left": return { pitch: 0, roll: a };
    case "right": return { pitch: 0, roll: -a };
  }
}

/** Whether a flinch of this kind has finished (the caller can stop applying offsets). */
export const reactDone = (t: number, staggered = false) => t >= (staggered ? REACT_STAGGER_TIME : REACT_TIME);

/**
 * A boss's flinch (veyrmarch.ff.reacts): the same lean as a mob's, for a body the boss module places
 * itself. `hit` records a blow; `step` advances time and returns the lean to lay on the rig group, or
 * null once it has finished (the caller then leaves the group upright). Bosses lean a little less than
 * the lighter foes do, so a heavy boss reads as heavy.
 */
export const BOSS_REACT_SCALE = 0.6;
export class Flinch {
  private cur: { side: ReactSide; t: number; heavy: boolean } | null = null;
  hit(foe: { x: number; z: number; yaw: number }, from: { x: number; z: number }, heavy: boolean) {
    this.cur = { side: reactSide(foe, from), t: 0, heavy };
  }
  clear() {
    this.cur = null;
  }
  step(dt: number, staggered: boolean): { pitch: number; roll: number } | null {
    const c = this.cur;
    if (!c) return null;
    c.t += dt;
    if (reactDone(c.t, staggered)) {
      this.cur = null;
      return { pitch: 0, roll: 0 };
    }
    const o = reactOffset(c.side, c.t, { heavy: c.heavy, staggered });
    return { pitch: o.pitch * BOSS_REACT_SCALE, roll: o.roll * BOSS_REACT_SCALE };
  }
}
