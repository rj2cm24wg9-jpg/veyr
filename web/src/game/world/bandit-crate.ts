import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, SphereGeometry, type BufferGeometry } from "three";
import { boxUV, tint } from "../engine/kit.ts";
import { rng } from "../engine/noise.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

/** How the bandits left it: still roped, its lid prised off and leant on the side, or its lid shoved half across. */
export type Plunder = "roped" | "open" | "ajar";

const S = 0.7, H = 0.62, POST = 0.07, ROPE = 0x9a8258;

/**
 * A carter's crate off the quarry road: slats nailed to corner posts, weathered board by board, with somebody else's
 * goods in it. Returns the parts of its lid. Drawn in the plank and canvas meshes the camp has already, on the footprint of the plain crate.
 */
export function banditCrate(put: typeof Put, ctx: Ctx, f: Frame, how: Plunder) {
  const r = rng(how.length * 31 + how.charCodeAt(0)), wood = new Color(0xf4e6d0);
  const board = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, shade = 1) =>
    put(ctx, "planks", boxUV(w, h, d, 0.8, 0.8), f, x, y, z, rx, ry, rz, wood.clone().multiplyScalar(shade * (0.74 + r() * 0.32)));
  const half = S / 2, slat = H / 3;
  // the dark inside, seen between the slats; a crate with its lid off is not full to the brim
  const full = how === "roped" ? H - 0.03 : H - 0.14;
  put(ctx, "flat", new BoxGeometry(S - 0.09, full, S - 0.09), f, 0, full / 2 + 0.02, 0, 0, 0, 0, 0x231b14, false);
  for (const x of [-1, 1]) for (const z of [-1, 1]) board(POST, H + 0.03, POST, x * (half - POST / 2 - 0.02), H / 2 + 0.01, z * (half - POST / 2 - 0.02), 0, 0, 0, 0.8);
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const y = 0.03 + slat * (k + 0.5), h = slat - 0.035, skew = (r() - 0.5) * 0.05;
    board(S, h, 0.028, 0, y, s * (half - 0.014), 0, 0, skew);
    board(0.028, h, S - 0.056, s * (half - 0.014), y, 0, skew);
  }
  const lidded: BufferGeometry[] = [];
  const lid = (x: number, y: number, z: number, rx: number, ry: number) => {
    // four boards on two battens, turned together: each is set out along the lid's own slope
    for (let k = 0; k < 4; k++) {
      const a = (k - 1.5) * (S / 4), g = boxUV(S + 0.04, 0.028, S / 4 - 0.012, 0.8, 0.8).translate(0, 0, a);
      g.userData.key = "planks";
      lidded.push(g);
      put(ctx, "planks", g, f, x, y, z, rx, ry, 0, wood.clone().multiplyScalar(0.8 + r() * 0.3));
    }
    for (const s of [-1, 1]) {
      const g = boxUV(0.07, 0.03, S - 0.04, 0.8, 0.8).translate(s * 0.24, 0.029, 0);
      g.userData.key = "planks";
      lidded.push(g);
      put(ctx, "planks", g, f, x, y, z, rx, ry, 0, 0xc8b69c);
    }
  };
  if (how === "roped") {
    lid(0, H + 0.045, 0, 0, 0);
    for (const s of [-1, 1]) put(ctx, "flat", new BoxGeometry(0.022, 0.02, S + 0.06), f, 0.03 * s, H + 0.1, 0, 0, 0.05 * s, 0, ROPE, false);
    put(ctx, "flat", new BoxGeometry(S + 0.08, 0.02, 0.022), f, 0, H + 0.1, 0.02, 0, 0, 0, ROPE, false);
    for (const s of [-1, 1]) {
      put(ctx, "flat", new BoxGeometry(0.022, H + 0.08, 0.02), f, 0.03, H / 2 + 0.06, s * (half + 0.025), 0, 0, 0, ROPE, false);
      put(ctx, "flat", new BoxGeometry(0.02, H + 0.08, 0.022), f, s * (half + 0.035), H / 2 + 0.06, 0.02, 0, 0, 0, ROPE, false);
    }
    put(ctx, "flat", new SphereGeometry(0.035, 6, 4), f, 0.02, H + 0.115, 0.02, 0, 0, 0, ROPE, false);
    return lidded;
  }
  // packing straw, heaped and ragged
  const straw = new ConeGeometry(0.42, 0.13, 9, 1), p = straw.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(i * 5.3) * 0.02);
  straw.scale(0.72, 1, 0.72).computeVertexNormals();
  const gold = new Color(0xa98d4e), out = new Color();
  tint(straw, (x, y, z) => out.copy(gold).multiplyScalar(0.7 + 0.3 * Math.sin(x * 60) * Math.cos(z * 47) + y));
  put(ctx, "flat", straw, f, 0, full + 0.075, 0, 0, 0, 0, 0xffffff, false);
  if (how === "open") {
    // jars of oil bound for the town, their necks out of the straw, and a bolt of madder cloth
    for (const [x, z, lean] of [[-0.15, -0.14, 0.12], [0.03, -0.17, -0.08], [-0.17, 0.05, 0.2]] as const) {
      put(ctx, "flat", new SphereGeometry(0.078, 8, 5), f, x, full + 0.08, z, lean, 0, 0, 0x8a5638, false);
      put(ctx, "flat", new CylinderGeometry(0.036, 0.03, 0.09, 7), f, x, full + 0.17, z + lean * 0.09, lean, 0, 0, 0x74452c, false);
    }
    put(ctx, "flat", new CylinderGeometry(0.075, 0.075, 0.42, 8).rotateX(Math.PI / 2), f, 0.17, full + 0.12, 0.04, 0.1, 0.25, 0, 0x7c3428, false);
    lid(0, S / 2 - 0.02, half + 0.17, Math.PI / 2 - 0.36, 0);
  } else {
    // quarry iron: bars under the lid they shoved across
    for (let k = 0; k < 3; k++) put(ctx, "flat", new BoxGeometry(0.07, 0.05, 0.4), f, -0.2 + k * 0.09, full + 0.12, 0.02 * k, 0, 0.12 * (k - 1), 0, k % 2 ? 0x4b4a4a : 0x5a5753, false);
    lid(0.2, H + 0.045, 0.06, 0, 0.3);
  }
  return lidded;
}
