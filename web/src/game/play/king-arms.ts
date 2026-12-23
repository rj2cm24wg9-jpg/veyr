// The Crownbreaker Axe, which a smith makes of the Grave King's marrow, in a hand and on a back. Looks only: weapons.ts asks here.
// His other prize, the Soulbreaker Pickaxe, is drawn with the rest of the picks (tier-tools.ts).
import { facets, heldLook } from "./held-look.ts";
import { Shapes, type P } from "./trinket-shapes.ts";

export const CROWNBREAKER_URL = "/models/shared_weapon_axe_crownbreaker.glb";
/** How far up from the foot the hand closes. */
const AXE_GRIP = 0.23;
/** Built with the working end toward +x; a held axe bites toward +z. A little short of that, so first person sees the cheek and not only the edge. */
const AXE_TURN = 0.55 - Math.PI / 2;

const BRIGHT: P = [204, 206, 206], GOLD: P = [196, 148, 66];
const GRAVE: P = [104, 126, 114], GDARK: P = [74, 92, 84], BONE: P = [214, 198, 164], HIDE: P = [84, 56, 48], MARROW: P = [158, 36, 40];

/** The small version for the Low tier: millimetres, foot on y = 0, no heavier than the plain axe it replaces. */
function smallAxe() {
  const s = new Shapes();
  s.turned([0, 0, 0], [[0, 27], [130, 20], [345, 24], [900, 27]], 3, (i) => [BONE, HIDE, GDARK][i]);
  // the blade: across at the eye, a seam of marrow, a long bearded edge
  const cut = (x: number, lo: number, hi: number, t: number): P[] => { const y = (lo + hi) / 2; return [[x, y, t], [x, hi, 0], [x, y, -t], [x, lo, 0]]; };
  s.loft([cut(8, 690, 850, 34), cut(118, 668, 866, 21), cut(136, 652, 874, 19), cut(222, 552, 930, 11), cut(290, 556, 920, 1)], (i) => [GRAVE, MARROW, GRAVE, BRIGHT][i]);
  const b = cut(-10, 722, 822, 26), tip: P = [-172, 716, 0];
  for (let j = 0; j < 4; j++) s.tri(b[(j + 1) % 4], tip, b[j], j % 3 ? GDARK : GRAVE);
  s.quad(b[3], b[2], b[1], b[0], GDARK);
  // the crown round the top of it
  s.turned([0, 0, 0], [[846, 44], [926, 60]], 4, GOLD);
  return s.rows;
}

export const crownbreakerAxe = (full: boolean) => heldLook(facets(smallAxe(), "crownbreaker", AXE_GRIP), AXE_GRIP, full ? CROWNBREAKER_URL : null, AXE_TURN);
