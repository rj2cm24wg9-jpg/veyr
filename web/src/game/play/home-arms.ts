// What a player forges at home, in a hand and on a back: the Hearthforged Blade, the Riveted War Axe and the Ember-Tip Spear.
// Looks only: weapons.ts asks here (scripts/home-arms/seam.mjs holds the exact lines).
import { facets, heldLook } from "./held-look.ts";
import { Shapes, type P } from "./trinket-shapes.ts";

export const HOME_BLADE_URL = "/models/shared_weapon_sword_hearthforged.glb";
export const HOME_AXE_URL = "/models/shared_weapon_axe_riveted.glb";
export const HOME_SPEAR_URL = "/models/shared_weapon_spear_embertip.glb";
/** How far up from the foot the hand closes. */
const BLADE_GRIP = 0.105, AXE_GRIP = 0.2, SPEAR_GRIP = 0.35;
/** Built with its edge toward +x; a held axe bites toward +z. A little short of that, so first person sees the cheek and not only the edge. */
const AXE_TURN = 0.55 - Math.PI / 2;
/** The blade is turned a little in the hand, so its face and not its edge is seen from before the hero and in first person alike. */
const BLADE_TURN = -0.6;

const COPPER: P = [176, 104, 66], BRIGHT: P = [226, 158, 112], SCALE: P = [66, 54, 52], HOT: P = [255, 140, 44], OAK: P = [122, 88, 58], CHAR: P = [60, 52, 48];
const IRON: P = [122, 124, 128], DARK: P = [80, 81, 86], EDGE: P = [204, 206, 206], STUD: P = [206, 152, 76], HIDE: P = [94, 60, 46], EMBER: P = [214, 88, 28], WHITE: P = [255, 214, 130];

/** Small versions for the Low tier: millimetres, foot on y = 0, no heavier than the plain shapes they replace. */
function smallBlade() {
  const s = new Shapes();
  s.turned([0, 0, 0], [[0, 16], [22, 27], [42, 17]], 4, COPPER);
  s.turned([0, 0, 0], [[36, 20], [180, 20]], 4, OAK);
  // the black heart shows on a flat down the middle, between two copper cheeks
  const cut = (y: number, w: number, t: number): P[] => [[w, y, 0], [w * 0.3, y, t], [-w * 0.3, y, t], [-w, y, 0], [-w * 0.3, y, -t], [w * 0.3, y, -t]];
  s.loft([cut(206, 34, 12), cut(380, 30, 11), cut(760, 45, 8), cut(1045, 2, 1)], (i, j) => (j % 3 === 1 ? (i === 0 ? HOT : i === 1 ? SCALE : COPPER) : j === 0 || j === 5 ? BRIGHT : COPPER));
  for (const d of [1, -1]) {
    const arm = (x: number, y: number, h: number, t: number): P[] => (d < 0 ? [[-x, y, t], [-x, y - h, 0], [-x, y, -t], [-x, y + h, 0]] : [[x, y + h, 0], [x, y, -t], [x, y - h, 0], [x, y, t]]);
    s.loft([arm(0, 194, 24, 24), arm(122, 162, 9, 8)], (_, j) => (j % 3 ? DARK : IRON));
  }
  return s.rows;
}

function smallAxe() {
  const s = new Shapes();
  s.turned([0, 0, 0], [[0, 28], [115, 23], [300, 24], [806, 26]], 3, (i) => [OAK, HIDE, OAK][i]);
  const cut = (x: number, lo: number, hi: number, t: number): P[] => { const y = (lo + hi) / 2; return [[x, y, t], [x, hi, 0], [x, y, -t], [x, lo, 0]]; };
  // hammer poll, eye, black plate, then the bright one let over its edge
  s.loft([cut(-118, 630, 724, 30), cut(-34, 606, 748, 40), cut(70, 604, 752, 22), cut(150, 556, 796, 18), cut(232, 488, 850, 11), cut(296, 500, 838, 1)], (i, j) => [DARK, IRON, DARK, IRON, EDGE][i] ?? EDGE);
  // a rivet's head on either cheek
  for (const d of [1, -1]) {
    const x = 186, y = 676, r = 17, b = 11 * d, tip: P = [x, y, 24 * d];
    const c: P[] = [[x + r, y, b], [x, y + r, b], [x - r, y, b], [x, y - r, b]];
    for (let j = 0; j < 4; j++) d > 0 ? s.tri(c[j], c[(j + 1) % 4], tip, STUD) : s.tri(c[(j + 1) % 4], c[j], tip, STUD);
  }
  return s.rows;
}

function smallSpear() {
  const s = new Shapes();
  s.turned([0, 0, 0], [[0, 16], [1020, 22], [1450, 24]], 3, (i) => (i ? CHAR : OAK));
  // the ember: red at the root, near white at the point
  const w: P[] = [[42, 1610, 0], [0, 1610, 14], [-42, 1610, 0], [0, 1610, -14]];
  for (let j = 0; j < 4; j++) {
    s.tri([0, 1430, 0], w[j], w[(j + 1) % 4], EMBER);
    s.tri(w[(j + 1) % 4], w[j], [0, 1930, 0], j % 2 ? HOT : WHITE);
  }
  // the tongs' two jaws
  for (const d of [1, -1]) {
    const a: P = [8 * d, 1440, 0], b: P = [66 * d, 1590, 14], c: P = [66 * d, 1590, -14], e: P = [36 * d, 1700, 0];
    const f: [P, P, P][] = [[a, c, b], [b, c, e], [a, b, e], [a, e, c]];
    for (const [p, q, r] of f) d > 0 ? s.tri(p, q, r, IRON) : s.tri(p, r, q, IRON);
  }
  return s.rows;
}

export const homeBlade = (full: boolean) => heldLook(facets(smallBlade(), "homeblade", BLADE_GRIP), BLADE_GRIP, full ? HOME_BLADE_URL : null, BLADE_TURN);
export const homeAxe = (full: boolean) => heldLook(facets(smallAxe(), "homeaxe", AXE_GRIP), AXE_GRIP, full ? HOME_AXE_URL : null, AXE_TURN);
export const homeSpear = (full: boolean) => heldLook(facets(smallSpear(), "homespear", SPEAR_GRIP), SPEAR_GRIP, full ? HOME_SPEAR_URL : null);
