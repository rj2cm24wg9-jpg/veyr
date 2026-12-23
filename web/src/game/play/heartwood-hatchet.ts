// The Heartwood Hatchet as it looks in a hand and on a back: the Warden's red heartwood under a smith's iron.
// Looks only, like his maul (thorn-maul.ts). weapons.ts asks for it (scripts/thorn-maul/seam.mjs holds the exact lines).
import { facets, heldLook } from "./held-look.ts";

export const HEARTWOOD_HATCHET_URL = "/models/shared_weapon_hatchet_heartwood.glb";
const GRIP = 0.16;
/** Rolled a little in the fist, so first person sees the cheek of the blade and not only its edge. */
const TURN = 0.55;

type P = readonly [number, number, number];
const RED: P = [150, 84, 58], DEEP: P = [112, 58, 42], MOSS: P = [104, 112, 58], IRON: P = [128, 126, 124], EDGE: P = [186, 184, 180], COAL: P = [255, 164, 70];

/** The small version: no more triangles than the plain axe it replaces. Millimetres, foot on y = 0, the edge toward +z. */
function small(): number[] {
  const rows: number[] = [];
  const tri = (a: P, b: P, c: P, ca: P, cb = ca, cc = ca) => rows.push(...a, ...ca, ...b, ...cb, ...c, ...cc);
  // the haft: four sides through four rings, bowed a little as the full one is
  const rings: [number, number, number, P][] = [[40, 17, 6, MOSS], [250, 16, -6, RED], [440, 15, 0, MOSS], [650, 17, 4, RED]];
  const at = (i: number, s: number): P => [Math.cos((s * Math.PI) / 2) * rings[i][1], rings[i][0], Math.sin((s * Math.PI) / 2) * rings[i][1] * 1.2 + rings[i][2]];
  for (let i = 0; i < 3; i++) for (let s = 0; s < 4; s++) {
    const [lo, hi] = [rings[i][3], s % 2 ? rings[i + 1][3] : DEEP];
    tri(at(i, s), at(i + 1, s), at(i + 1, s + 1), lo, hi, hi);
    tri(at(i, s), at(i + 1, s + 1), at(i, s + 1), lo, hi, lo);
  }
  // an iron spike closes the foot
  for (let s = 0; s < 4; s++) tri(at(0, s), at(0, s + 1), [0, 0, 0], IRON);
  // the eye: an iron block round the top of the haft, a spike behind it
  const eye = (x: number, y: number, z: number): P => [x * 30, y ? 690 : 590, z ? 38 : -34];
  const q = (a: P, b: P, c: P, d: P, k: P) => { tri(a, b, c, k); tri(a, c, d, k); };
  for (const x of [-1, 1]) {
    const f: P[] = [eye(x, 0, 0), eye(x, 1, 0), eye(x, 1, 1), eye(x, 0, 1)];
    if (x > 0) q(f[0], f[1], f[2], f[3], IRON);
    else q(f[3], f[2], f[1], f[0], IRON);
    // the coal set in each cheek
    const c: P = [x * 40, 640, 2], d: P[] = [[x * 31, 620, 2], [x * 31, 640, -18], [x * 31, 660, 2], [x * 31, 640, 22]];
    for (let i = 0; i < 4; i++) { if (x > 0) tri(d[i], d[(i + 1) % 4], c, COAL); else tri(d[(i + 1) % 4], d[i], c, COAL); }
  }
  q(eye(-1, 1, 0), eye(-1, 1, 1), eye(1, 1, 1), eye(1, 1, 0), IRON);
  const back: P = [0, 652, -114], b: P[] = [eye(-1, 0, 0), eye(-1, 1, 0), eye(1, 1, 0), eye(1, 0, 0)];
  for (let i = 0; i < 4; i++) tri(b[i], b[(i + 1) % 4], back, IRON);
  // the blade: two cheeks from the eye to a hooked edge
  const edge: P[] = [[0, 480, 88], [0, 560, 150], [0, 650, 170], [0, 750, 146], [0, 840, 66]];
  for (const x of [-1, 1]) {
    const bot: P = [x * 14, 604, 34], top: P = [x * 14, 682, 34];
    const face = (a: P, c: P, e: P, ka: P, kc: P, ke: P) => (x > 0 ? tri(a, c, e, ka, kc, ke) : tri(c, a, e, kc, ka, ke));
    face(bot, edge[1], edge[0], IRON, EDGE, EDGE);
    face(bot, edge[2], edge[1], IRON, EDGE, EDGE);
    face(bot, top, edge[2], IRON, IRON, EDGE);
    face(top, edge[3], edge[2], IRON, EDGE, EDGE);
    face(top, edge[4], edge[3], IRON, EDGE, EDGE);
  }
  return rows;
}

export const heartwoodHatchet = (full: boolean) => heldLook(facets(small(), "heartwood-hatchet", GRIP), GRIP, full ? HEARTWOOD_HATCHET_URL : null, TURN);
