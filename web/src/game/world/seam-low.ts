/**
 * Things in the gallery that stop your feet and nothing else: the tub, its heap and the buffer stop come up to the waist,
 * so the camera, a glance at the ore and a bolt all pass over them.
 */
import type { Box, Colliders } from "./collide";

/**
 * Collider boxes have no height that Colliders.hit() asks about, and what it finds pulls the camera in as a wall does. A box
 * drawn in past nothing in one direction, by the widest margin hit() is asked with (0.25, the camera's), is never found by it,
 * while resolve() still keeps everybody their own radius off the line that is left. seam-solid.test.ts holds both to that.
 *
 * A thing is filled with such lines, never only outlined: no further apart than a player's radius (0.42) and entered from the
 * middle outward, so that whoever finds themselves inside is handed from line to line and is out in one step.
 */
const PAST = 0.25;

export type Rail = { set(x: number, z: number, yaw: number, half: number): void };

/** A waist-high line that may be moved about within `reach` of a point. `yaw` 0 lies along z; `half` is half its length. */
export function lowLine(col: Colliders, x: number, z: number, reach: number, on?: () => boolean): Rail {
  const b: Box = col.box(x, z, reach * Math.SQRT2, reach * Math.SQRT2, 0, on);
  b.hx = -PAST;
  return {
    set(x, z, yaw, half) {
      b.c = Math.cos(yaw); b.s = Math.sin(yaw); b.hz = half;
      b.x = x - PAST * b.c; b.z = z + PAST * b.s;
    },
  };
}

/** Something narrow that stands still, as thick as `r`: feet stop at it from every side, and the camera passes. */
export function lowPost(col: Colliders, x: number, z: number, r: number) {
  for (const yaw of [0, Math.PI / 2]) lowLine(col, x, z, r + PAST).set(x, z, yaw, r);
}
