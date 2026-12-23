// Two boss rewards in a hand and on a back: Stevie's grill flipper and Captain Finlay's black longsword. Their first owners
// carry them too, and so does every friend's screen: all three ask weapons.ts, which asks here.
// Looks only (scripts/boss-arms/seam.mjs holds the exact lines).
import { facets, heldLook } from "./held-look.ts";
import { Shapes, type P } from "./trinket-shapes.ts";

export const FLIPPER_URL = "/models/shared_weapon_mace_flipper.glb";
export const LONGSWORD_URL = "/models/shared_weapon_greatsword_finlay.glb";
/** How far up from the foot the hand closes. */
const FLIPPER_GRIP = 0.17, LONGSWORD_GRIP = 0.235;
/** Turned a little in the hand, so that the plate shows its face from beside the hero and in first person alike. */
const FLIPPER_TURN = -0.35;

const IRON: P = [104, 106, 112], BRIGHT: P = [186, 188, 190], SOOT: P = [52, 46, 44], EMBER: P = [226, 118, 44], ASH: P = [122, 86, 56], RED: P = [158, 48, 40], CLOTH: P = [206, 192, 168];
const BLACK: P = [42, 43, 50], FLAT: P = [74, 76, 84], HIDE: P = [66, 44, 50], GOLD: P = [184, 138, 66];

/** Small versions for the Low tier: foot on y = 0, flat in the x plane, no heavier than the plain shapes they replace. */
function smallFlipper() {
  const s = new Shapes();
  const at = (y: number) => -55 * Math.min(1, Math.max(0, (y - 420) / 220)) + 0.11 * Math.max(0, y - 660); // the crank of the neck
  const flat = (y: number, a: number, b: number, t: number): P[] => [[b, y, at(y) + t], [a, y, at(y) + t], [a, y, at(y) - t], [b, y, at(y) - t]];
  s.turned([0, 0, 0], [[8, 13], [90, 25], [340, 23]], 4, ASH);
  s.turned([0, 0, 0], [[340, 24], [376, 29], [412, 20]], 4, (i) => (i ? RED : IRON));
  s.loft([flat(400, -13, 13, 9), flat(640, -26, 26, 7)], IRON);
  const wide = (y: number) => 108 + (y - 680) * 0.11;
  s.loft([flat(640, -56, 56, 6), flat(735, -wide(735), wide(735), 6)], SOOT);
  for (let k = 0; k < 4; k++) {
    const cut = (y: number) => flat(y, -wide(y) + (2 * wide(y) * (k + (k ? 0.17 : 0))) / 4, -wide(y) + (2 * wide(y) * (k + (k < 3 ? 0.83 : 1))) / 4, 6);
    s.loft([cut(735), cut(945)], (_, j) => (j % 2 ? BRIGHT : SOOT));
  }
  s.loft([flat(945, -wide(945), wide(945), 6), flat(1012, -wide(1012), wide(1012), 6), flat(1045, -138, 138, 1)], (i) => (i ? EMBER : SOOT));
  s.strap([18, 396, -34], [74, 262, -36], [-0.92, -0.38, 0], 36, 5, RED);
  s.strap([18, 392, -30], [40, 306, -31], [-0.96, -0.27, 0], 30, 5, CLOTH);
  return s.rows;
}

function smallLongsword() {
  const s = new Shapes();
  // the parrying lugs are the blade itself, drawn wide for a hand's breadth
  const cut = (y: number, w: number, t: number): P[] => [[w, y, 0], [0, y, t], [-w, y, 0], [0, y, -t]];
  s.turned([0, 0, 0], [[4, 16], [46, 46], [88, 16]], 4, GOLD);
  s.turned([0, 0, 0], [[80, 20], [350, 22]], 4, HIDE);
  s.loft([cut(372, 29, 10), cut(495, 29, 10), cut(522, 72, 4), cut(530, 40, 10), cut(1160, 33, 8), cut(1455, 20, 4), cut(1520, 2, 1)], (i, j) => (i < 3 ? FLAT : j % 2 ? BLACK : j === 0 ? BRIGHT : FLAT));
  for (const d of [1, -1]) {
    const arm = (x: number, y: number, h: number, t: number): P[] => (d < 0 ? [[-x, y, t], [-x, y - h, 0], [-x, y, -t], [-x, y + h, 0]] : [[x, y + h, 0], [x, y, -t], [x, y - h, 0], [x, y, t]]);
    s.loft([arm(0, 356, 24, 17), arm(194, 436, 5, 3)], BLACK);
  }
  s.loft([[[27, 364, 24], [0, 402, 24], [-27, 364, 24], [0, 326, 24]], [[27, 364, -24], [0, 402, -24], [-27, 364, -24], [0, 326, -24]]], GOLD);
  return s.rows;
}

export const stevieFlipper = (full: boolean) => heldLook(facets(smallFlipper(), "flipper", FLIPPER_GRIP), FLIPPER_GRIP, full ? FLIPPER_URL : null, FLIPPER_TURN);
export const finlayLongsword = (full: boolean) => heldLook(facets(smallLongsword(), "longsword", LONGSWORD_GRIP), LONGSWORD_GRIP, full ? LONGSWORD_URL : null);
