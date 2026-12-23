import type { Solid } from "./fallShot.ts";

/**
 * Which way a great foe topples. It falls on its back, along the line it faced; where a pillar stands in that line its
 * body would come to lie through the stone, so it turns as it goes down, by the least that lets it lie clear.
 */

/** from its heels to the crown of its head, behind where it stood, and half its width with the arms out */
const HEELS = 0.3;
const CROWN = 2.3;
const HALF = 0.65;
const STEP = Math.PI / 24;

/** How much of a body lying from (x, z) with its head away from `yaw` is in something solid: 0 is none. The head counts most. */
export function buried(hit: Solid, x: number, z: number, yaw: number) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  let n = 0;
  for (let d = -HEELS; d <= CROWN + 1e-6; d += 0.2)
    for (const w of [-HALF, -HALF / 2, 0, HALF / 2, HALF]) if (hit(x - s * d + c * w, z - c * d - s * w, 0.05)) n += d > 1.3 ? 3 : 1;
  return n;
}

/** The turn from the way it faced to the way it falls: 0 where it has room as it stands. */
export function toppleTurn(hit: Solid, x: number, z: number, yaw: number) {
  let best = 0, least = buried(hit, x, z, yaw);
  for (let i = 1; i <= 24 && least > 0; i++)
    for (const turn of [i * STEP, -i * STEP]) {
      const n = buried(hit, x, z, yaw + turn);
      if (n < least) (best = turn), (least = n);
    }
  return best;
}
