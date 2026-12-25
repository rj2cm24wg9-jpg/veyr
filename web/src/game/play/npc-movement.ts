export function npcMoveSpeed(def: { speed?: number; runSpeed?: number }, distance: number, goHome: boolean): number {
  return def.runSpeed && distance > (goHome ? 10 : 14) ? def.runSpeed : def.speed ?? 1.35;
}

/**
 * The next step of somebody who is expected elsewhere and finds you in the way: straight on (`ax, az`), or round you, the
 * more so the nearer they are, on the side that gets them there. `x, z` is where they are, seen from you.
 */
export function roundYou(ax: number, az: number, x: number, z: number): { x: number; z: number } {
  const d = Math.hypot(x, z) || 0.01, ux = x / d, uz = z / d, into = -(ax * ux + az * uz);
  if (d >= 1.6 || into <= 0) return { x: ax, z: az };
  const less = into * Math.min(1, (1.6 - d) / 0.7), gx = ax + ux * less, gz = az + uz * less, g = Math.hypot(gx, gz);
  // dead ahead either side will do
  return g < 0.02 ? { x: uz, z: -ux } : { x: gx / g, z: gz / g };
}

/**
 * Held up on the way to a stop: far from any player they are put down at it. Not when they are beside it already:
 * something stands there, they would be pushed straight off again and never go on.
 */
export const skipsAhead = (distance: number, toPlayer: number) => toPlayer > 14 && distance > 1.5;
