/**
 * Where to stand to look at a boss that has just gone down: beside the hero rather than behind, near enough to see it,
 * where nothing solid lies between the view and its head, its middle and its feet. Where every side is shut in (it fell
 * under a roof of its own) the view goes up and looks over.
 */
export type Solid = (x: number, z: number, pad: number) => boolean;
export type FallView = { side: number; rad: number; up: number };

/** Whether what a boss lies on hides it from a view at this bearing. */
export type Hides = (bearing: number) => boolean;

/** beside the hero first, then round towards the far side; never from behind the hero, who would be in the way */
const SIDES = [1, 1.2, 1.4, 0.8, 1.6, 1.8, 2, 2.2, 2.4, 2.6, 2.8, 3].flatMap((s) => [s, -s]);
const RADS = [5, 4.2, 3.6];
/** on a phone held upright a body its full length needs more room */
const RADS_NARROW = [7.4, 6.6, 5.8, 5];
/** the room the view itself needs */
const ROOM = 0.6;
/** how far the head or the feet may lie from where it stood, half the width of either, and that with air round it */
const LENGTH = 2;
const HALF = 0.45;
const AIRY = 0.95;

/** Solid anywhere within `r`: the colliders answer for one grid cell at a time, so a wide pad alone misses the next cell's. */
export function near(hit: Solid, x: number, z: number, r: number) {
  if (hit(x, z, 0.3)) return true;
  for (let k = 0; k < 8; k++) if (hit(x + Math.sin((k * Math.PI) / 4) * r, z + Math.cos((k * Math.PI) / 4) * r, 0.1)) return true;
  return false;
}

/** Nothing solid on the straight line between two points, but for the last `short` of it. */
function clear(hit: Solid, x0: number, z0: number, x1: number, z1: number, short: number) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  for (let s = 0; s < len - short; s += 0.2) if (hit(x0 + ((x1 - x0) * s) / len, z0 + ((z1 - z0) * s) / len, 0.05)) return false;
  return true;
}

/** How much of a place about as wide as a head can be seen: 0 to 3. */
export function sees(hit: Solid, x0: number, z0: number, x1: number, z1: number, short: number, half = HALF) {
  const len = Math.hypot(x1 - x0, z1 - z0) || 1;
  const ax = ((z1 - z0) / len) * half, az = (-(x1 - x0) / len) * half;
  let n = 0;
  for (const k of [-1, 0, 1]) if (clear(hit, x0, z0, x1 + ax * k, z1 + az * k, short)) n++;
  return n;
}

/**
 * `toHero`: the bearing from the body to the hero. `yaw`: the way it faced; it lies along that line, most often on its
 * back with its head away. `raised`: it lies on top of something, which is under the view and not in its way.
 */
export function fallView(hit: Solid, x: number, z: number, toHero: number, yaw: number, raised = false, hides?: Hides, narrow = false): FallView {
  const rads = narrow ? RADS_NARROW : RADS;
  // [how far along the way it faced, what a clear sight of it is worth]: the head before the rest
  const parts = raised ? [[0, 1]] : [[-LENGTH, 4], [-LENGTH / 2, 3], [0, 3], [LENGTH, 1]];
  const all = parts.reduce((n, [, worth]) => n + 3 * worth, 0);
  let best: FallView | null = null;
  let bestN = -Infinity;
  for (const rad of raised && !narrow ? rads.slice(0, 1) : rads)
    for (const side of SIDES) {
      if (hides?.(toHero + side)) continue;
      const vx = x + Math.sin(toHero + side) * rad;
      const vz = z + Math.cos(toHero + side) * rad;
      if (near(hit, vx, vz, ROOM)) continue;
      // the middle has to be seen, or it is no view of the body at all
      const short = raised ? 3 : 0.5;
      if (!clear(hit, vx, vz, x, z, short)) continue;
      const share = (half: number) => parts.reduce((sum, [k, worth]) => sum + worth * sees(hit, vx, vz, x + Math.sin(yaw) * k, z + Math.cos(yaw) * k, short, half), 0) / all;
      // what is seen counts first; then its length across the picture rather than end on, the head at the near end, and air round it
      const from = toHero + side - yaw;
      const across = Math.abs(Math.sin(from));
      // end on it is all crown or all boots, and no picture of a body: worth going round to a side that sees a little less
      // up on something there are no stones to mind, and its own chest hides the face from square on: well round to the head's end
      const look = raised ? across - Math.cos(from) : across - 0.35 * Math.cos(from) + share(AIRY) - 5 * Math.max(0, 0.7 - across);
      const n = 12 * share(HALF) + look - 0.1 * Math.abs(Math.abs(side) - 1) - (narrow ? 0.6 : 0.1) * (rads[0] - rad);
      if (n > bestN) (best = { side, rad, up: 2.1 }), (bestN = n);
    }
  return best ?? { side: SIDES[0], rad: 3.4, up: 6 };
}
