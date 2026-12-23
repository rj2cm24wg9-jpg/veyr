// What the Grave King leaves, in a hand and on a back: his Soulbreaker Pickaxe, and the Crownbreaker Axe a smith makes of his
// marrow. Looks only: weapons.ts asks here (scripts/king-arms/seam.mjs holds the exact lines).
import { facets, heldLook } from "./held-look.ts";
import { Shapes, type P } from "./trinket-shapes.ts";

export const SOULBREAKER_URL = "/models/shared_tool_pickaxe_soulbreaker.glb";
export const CROWNBREAKER_URL = "/models/shared_weapon_axe_crownbreaker.glb";
/** How far up from the foot the hand closes. */
const PICK_GRIP = 0.17, AXE_GRIP = 0.23;
/** Built with the working end toward +x; a held axe bites toward +z. A little short of that, so first person sees the cheek and not only the edge. */
const AXE_TURN = 0.55 - Math.PI / 2;
/** The pick goes past it instead: its beak then hooks across the view in first person, not up along its own haft. */
const PICK_TURN = 0.72 - Math.PI;

const ASH: P = [122, 86, 56], LINEN: P = [214, 200, 168], STEEL: P = [140, 144, 150], BRIGHT: P = [204, 206, 206], SHADE: P = [98, 102, 108], GOLD: P = [196, 148, 66], AMBER: P = [255, 172, 74];
const GRAVE: P = [104, 126, 114], GDARK: P = [74, 92, 84], BONE: P = [214, 198, 164], HIDE: P = [84, 56, 48], MARROW: P = [158, 36, 40];

/** Small versions for the Low tier: millimetres, foot on y = 0, no heavier than the plain shapes they replace. */
function smallPick() {
  const s = new Shapes();
  s.turned([0, 0, 0], [[0, 27], [440, 23], [690, 29]], 3, (i) => (i ? LINEN : ASH));
  // one bar from the chisel to the root of the beak, then its point
  const bar = (x: number, y: number, h: number, t: number): P[] => [[x, y, t], [x, y + h, 0], [x, y, -t], [x, y - h, 0]];
  const r = [bar(-226, 718, 46, 3), bar(-46, 740, 42, 34), bar(46, 740, 42, 34), bar(230, 716, 22, 15)], tip: P = [345, 612, 0];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) s.quad(r[i][j], r[i + 1][j], r[i + 1][(j + 1) % 4], r[i][(j + 1) % 4], i === 1 ? (j % 3 ? GOLD : AMBER) : j % 3 ? SHADE : STEEL);
  s.quad(r[0][0], r[0][1], r[0][2], r[0][3], BRIGHT);
  for (let j = 0; j < 4; j++) s.tri(r[3][j], tip, r[3][(j + 1) % 4], BRIGHT);
  return s.rows;
}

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

export const soulbreakerPick = (full: boolean) => heldLook(facets(smallPick(), "soulbreaker", PICK_GRIP), PICK_GRIP, full ? SOULBREAKER_URL : null, PICK_TURN);
export const crownbreakerAxe = (full: boolean) => heldLook(facets(smallAxe(), "crownbreaker", AXE_GRIP), AXE_GRIP, full ? CROWNBREAKER_URL : null, AXE_TURN);
