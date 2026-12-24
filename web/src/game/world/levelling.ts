/**
 * Levelling: one height held all round the miner. What stands above it comes away, nearest first and from the top down;
 * uneven turf at that height is beaten flat; and what lies below it is filled from the bottom up.
 */
import type { Aim, Cell, DigField } from "./digField.ts";

export const LEVEL_REACH = 3.7;
/** How far to the side still counts as in front, how far above the height is worked, and how deep a hole is filled from the bottom. */
const AHEAD = 0.45, HIGH = 4, LOW = 8;
const SIDES = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]] as const;
type Eye = readonly [x: number, y: number, z: number];

/** The columns that can be worked from here: those in front, nearest first, and last the one underfoot. */
function columns(eye: Eye, dir: readonly number[]) {
  const i0 = Math.floor(eye[0]), l0 = Math.floor(eye[2]), len = Math.hypot(dir[0], dir[2]) || 1, out: { i: number; l: number; d: number; own: boolean }[] = [];
  for (let i = i0 - 4; i <= i0 + 4; i++) for (let l = l0 - 4; l <= l0 + 4; l++) {
    const x = i + 0.5 - eye[0], z = l + 0.5 - eye[2], d = Math.hypot(x, z), own = i === i0 && l === l0;
    if (d < LEVEL_REACH && (own || x * dir[0] + z * dir[2] > AHEAD * d * len)) out.push({ i, l, d: own ? 9 : d, own });
  }
  return out.sort((a, b) => a.d - b.d);
}
/** A block as the eye meets it, by whichever of its sides lies open and in reach; null where it is hidden. */
function seen(f: DigField, eye: Eye, c: Cell): Aim | null {
  for (const [x, y, z] of SIDES) {
    if (f.solid(c[0] + x, c[1] + y, c[2] + z)) continue;
    const d = [c[0] + 0.5 + x * 0.45 - eye[0], c[1] + 0.5 + y * 0.45 - eye[1], c[2] + 0.5 + z * 0.45 - eye[2]], far = Math.hypot(d[0], d[1], d[2]);
    if (far > LEVEL_REACH || d[0] * x + d[1] * y + d[2] * z >= 0) continue;
    const hit = f.aim(eye, d, far + 0.2);
    if (hit && hit.cell[0] === c[0] && hit.cell[1] === c[1] && hit.cell[2] === c[2]) return hit;
  }
  return null;
}

/** The next block in the way. Where every one of them is beyond the miner's `can`, the first, so that they are told why. */
export function toCut(f: DigField, eye: Eye, dir: readonly number[], level: number, can: (c: Cell) => boolean): Aim | null {
  let hard: Aim | null = null;
  for (const { i, l } of columns(eye, dir)) for (let j = level + HIGH; j >= level; j--) {
    const a = f.solid(i, j, l) ? seen(f, eye, [i, j, l]) : null;
    if (a && can(a.cell)) return a;
    hard ??= a;
  }
  return hard;
}
/** The next patch of turf at this height that stands proud of it, or falls short, by more than a hand's breadth. */
export function toTamp(f: DigField, eye: Eye, dir: readonly number[], level: number, can: (c: Cell) => boolean): Aim | null {
  for (const { i, l } of columns(eye, dir)) {
    const c: Cell = [i, level - 1, l];
    if (!f.lawn(...c) || ![[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]].some(([x, z]) => Math.abs(f.height(i + x, l + z) - level) > 0.1) || !can(c)) continue;
    const a = seen(f, eye, c);
    if (a) return a;
  }
  return null;
}
/** The next gap to fill, in the nearest hole whose mouth can be seen: what is thrown in lies at the bottom, or lodges between its walls. A hole with something in the way there is passed over whole, or it would be buried. */
export function toFill(f: DigField, eye: Eye, dir: readonly number[], level: number, can: (c: Cell) => boolean): Cell | null {
  for (const { i, l, own } of columns(eye, dir)) {
    if (own || f.solid(i, level - 1, l)) continue;
    const d = [i + 0.5 - eye[0], level - 0.1 - eye[1], l + 0.5 - eye[2]];
    if (f.aim(eye, d, Math.hypot(d[0], d[1], d[2]) - 0.2)) continue;
    let j = level - 1;
    while (j > level - LOW && !f.solid(i, j - 1, l)) j--;
    for (; j < level; j++) if (!f.placeIssue([i, j, l])) {
      if (can([i, j, l])) return [i, j, l];
      break;
    }
  }
  return null;
}
