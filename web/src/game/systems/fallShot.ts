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

/** `toHero`: the bearing from the body to the hero. `raised`: it lies on top of something, which is under the view and not in its way. */
export function fallView(hit: Solid, x: number, z: number, toHero: number, raised = false, hides?: Hides): FallView {
  let best = SIDES[0];
  let bestN = -1;
  const start = raised ? 3.4 : 1.5;
  const all = Math.floor((RAD + 0.4 - start) / STEP) + 1;
  for (const side of SIDES) {
    if (hides?.(toHero + side)) continue;
    let n = 0;
    for (; n < all; n++) {
      const s = start + n * STEP;
      const px = x + Math.sin(toHero + side) * s;
      const pz = z + Math.cos(toHero + side) * s;
      if (s > 2.4 ? near(hit, px, pz, ROOM) : hit(px, pz, 0.3)) break;
    }
    if (n === all) return { side, rad: RAD, up: 2.1 };
    if (n > bestN) (best = side), (bestN = n);
  }
  return { side: best, rad: 3.4, up: 6 };
}
