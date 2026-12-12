/**
 * Target switching (CB-06): while a foe is held in view, step to the nearest foe to its left or
 * right on screen, within 16 m, without letting go of the lock.
 *
 * Pure geometry. `Game.ts` supplies the foes the lock can already take (`lockCandidates`) and the
 * camera yaw; bindings are Z / X, the mouse wheel and a right-stick flick. A touch swipe on the
 * lock button needs `ui/Controls.tsx` and is a separate change.
 *
 * Screen direction: the camera looks along (sin yaw, cos yaw) and its right is (-cos yaw, sin yaw)
 * (the movement code's own convention), so a foe at bearing `b` from the view centre is on the
 * right of the screen when `b < 0`.
 */

export type LockDir = "left" | "right";
export type Foe<T> = { ref: T; x: number; z: number };

/** Radians a foe must be beyond the held one to count as "in that direction" (a foe straight behind it does not). */
export const SWITCH_MIN = 0.04;
export const SWITCH_RANGE = 16;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A point's horizontal screen offset in radians from the view centre; positive is right of centre. */
export function screenX(from: { x: number; z: number }, camYaw: number, x: number, z: number): number {
  return -wrap(Math.atan2(x - from.x, z - from.z) - camYaw);
}

/**
 * The foe to switch to, or null to stay on the current one. Among foes within range that are
 * past the held foe in `dir`, the one with the smallest angular gap wins; ties go to the nearer foe.
 */
export function switchTarget<T>(
  foes: Foe<T>[], current: T | null, dir: LockDir, from: { x: number; z: number }, camYaw: number, range = SWITCH_RANGE,
): T | null {
  const cur = foes.find((f) => f.ref === current);
  if (!cur) return null;
  const sign = dir === "right" ? 1 : -1;
  const at = screenX(from, camYaw, cur.x, cur.z);
  let best: T | null = null;
  let bestGap = Infinity;
  let bestD = Infinity;
  for (const f of foes) {
    if (f.ref === current) continue;
    const d = Math.hypot(f.x - from.x, f.z - from.z);
    if (d > range) continue;
    const gap = (screenX(from, camYaw, f.x, f.z) - at) * sign;
    if (gap < SWITCH_MIN) continue;
    if (gap < bestGap - 1e-9 || (Math.abs(gap - bestGap) <= 1e-9 && d < bestD)) {
      best = f.ref;
      bestGap = gap;
      bestD = d;
    }
  }
  return best;
}
