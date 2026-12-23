/**
 * Where to stand to look at a boss that has just gone down: beside the hero rather than behind, on the side where
 * nothing solid lies between the view and the body. Where every side is shut in (it fell against a wall, or under a
 * roof of its own) the view goes up and looks over.
 */
export type Solid = (x: number, z: number, pad: number) => boolean;
export type FallView = { side: number; rad: number; up: number };

const SIDES = [1, -1, 1.4, -1.4, 1.9, -1.9, 2.4, -2.4];
const RAD = 5;
const STEP = 0.4;
/** the room the view itself needs */
const ROOM = 0.9;

/** Solid anywhere within `r`: the colliders answer for one grid cell at a time, so a wide pad alone misses the next cell's. */
function near(hit: Solid, x: number, z: number, r: number) {
  if (hit(x, z, 0.3)) return true;
  for (let k = 0; k < 8; k++) if (hit(x + Math.sin((k * Math.PI) / 4) * r, z + Math.cos((k * Math.PI) / 4) * r, 0.1)) return true;
  return false;
}

/** Whether what a boss lies on hides it from a view at this bearing. */
export type Hides = (bearing: number) => boolean;

/** how far the head or the feet may lie from where it stood */
const LENGTH = 2;

/** Nothing solid on the straight line between two points, but for the last stretch at the body's end. */
function sees(hit: Solid, x0: number, z0: number, x1: number, z1: number) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  for (let s = 0; s < len - 0.4; s += 0.25) if (hit(x0 + ((x1 - x0) * s) / len, z0 + ((z1 - z0) * s) / len, 0.3)) return false;
  return true;
}

/**
 * `toHero`: the bearing from the body to the hero. `yaw`: the way it faced; it lies along that line, forwards or back.
 * `raised`: it lies on top of something, which is under the view and not in its way.
 */
export function fallView(hit: Solid, x: number, z: number, toHero: number, yaw: number, raised = false, hides?: Hides): FallView {
  const start = raised ? 3.4 : 1.5;
  const all = Math.floor((RAD + 0.4 - start) / STEP) + 1;
  let best = SIDES[0];
  let bestN = -1;
  for (const side of SIDES) {
    if (hides?.(toHero + side)) continue;
    const sin = Math.sin(toHero + side);
    const cos = Math.cos(toHero + side);
    let n = 0;
    for (; n < all; n++) {
      const s = start + n * STEP;
      if (s > 2.4 ? near(hit, x + sin * s, z + cos * s, ROOM) : hit(x + sin * s, z + cos * s, 0.3)) break;
    }
    // head and feet each in plain sight count for more than any side's room short of that
    if (n === all && !raised) for (const k of [-LENGTH, LENGTH]) if (sees(hit, x + sin * RAD, z + cos * RAD, x + Math.sin(yaw) * k, z + Math.cos(yaw) * k)) n++;
    if (n === all + (raised ? 0 : 2)) return { side, rad: RAD, up: 2.1 };
    if (n > bestN) (best = side), (bestN = n);
  }
  return bestN >= all ? { side: best, rad: RAD, up: 2.1 } : { side: best, rad: 3.4, up: 6 };
}
