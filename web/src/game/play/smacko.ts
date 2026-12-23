// Smacko as it looks in a hand and on a back: a chewed blade with Boe's red collar for a guard and the bell still on it.
// Looks only. weapons.ts asks for it (scripts/worn-trinkets/seam.mjs holds the exact lines).
import { facets, heldLook } from "./held-look.ts";
import { Shapes, type P } from "./trinket-shapes.ts";

export const SMACKO_URL = "/models/shared_weapon_sword_smacko.glb";
const GRIP = 0.115;
const STEEL: P = [128, 133, 140], EDGE: P = [190, 194, 198], RED: P = [150, 44, 36], HIDE: P = [84, 58, 40], BONE: P = [206, 190, 158], BRASS: P = [204, 150, 66], RIM: P = [150, 104, 44];

/** The small version, no heavier than the plain sword it replaces. Foot on y = 0, flat in the x plane, sharp side on +x. */
function small() {
  const s = new Shapes();
  const cut = (y: number, a: number, b: number, t: number): P[] => [[b, y, 0], [(a + b) / 2, y, t], [a, y, 0], [(a + b) / 2, y, -t]];
  s.loft([cut(215, -31, 33, 13), cut(440, -33, 40, 12), cut(465, -14, 41, 11), cut(490, -34, 42, 12), cut(780, -36, 58, 10), cut(955, 19, 25, 2)], (_, j) => (j === 0 || j === 3 ? EDGE : STEEL));
  s.turned([0, 0, 0], [[0, 23], [46, 19], [215, 20]], 4, (i) => (i ? HIDE : BONE));
  const hoop = (y: number, r: number): P[] => Array.from({ length: 8 }, (_, j) => { const a = (Math.PI * j) / 4; return [Math.cos(a) * 90 * r, y - 14 * Math.cos(a), Math.sin(a) * 46 * r] as const; });
  s.loft([hoop(206, 1), hoop(240, 1), hoop(246, 0.82)], (i) => (i ? HIDE : RED));
  s.turned([110, 172, 0], [[-31, 12], [2, 34], [34, 9]], 4, (i) => (i ? BRASS : RIM));
  return s.rows;
}

export const smacko = (full: boolean) => heldLook(facets(small(), "smacko", GRIP), GRIP, full ? SMACKO_URL : null);
