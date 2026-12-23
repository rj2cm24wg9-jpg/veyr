import type { ArmourLook } from "./rig.ts";
import type { ArmourKit } from "./bronze-armour.ts";

// The Hardened Hide Vest: boiled ox-blood hide, darker and heavier than the tan Leather Jerkin it is made from.
// A tall collar, one great layered shoulder, a studded baldric and hide flaps at the belt. Chest only.

export const HIDE_COL = { base: 0x9a3e24, trim: 0x46281a, accent: 0xe6dab4 };

const STRAP = 0xa87c46;

export function hardenedParts({ add, panel, lathe }: ArmourKit, a: ArmourLook, f: number) {
  if (a.chest !== "hardened") return;
  const { base, trim, accent } = HIDE_COL;
  add("spine", lathe([[0, 0.02], [0.226, 0.02], [0.214, 0.22], [0, 0.22], [0, 0.02]], 14, 1.06), trim);
  add("chest", lathe([
    [0, 0.22], [0.055, 0.215], [0.12, 0.195], [0.17, 0.15], [0.202, 0.08],
    [0.196, -0.025], [0.165, -0.12], [0.15, -0.2], [0.12, -0.27], [0, -0.27], [0, 0.22],
  ], 10, 0.68).translate(0, 0, 0.004), base);
  add("neck", lathe([[0.075, -0.045], [0.128, -0.045], [0.112, 0.055], [0.092, 0.055], [0.075, -0.045]], 8, 0.95), trim);
  // the baldric, shoulder to hip, with bone studs
  panel("chest", [[-0.18, -0.16], [-0.09, -0.2], [0.2, 0.14], [0.11, 0.19]], STRAP, false, 0, 0, 0.15, 0.01, 0.006);
  for (const [x, y] of [[-0.11, -0.14], [-0.04, -0.06], [0.04, 0.03], [0.11, 0.11]] as const) {
    panel("chest", [[-0.022, 0], [0, 0.022], [0.022, 0], [0, -0.022]], accent, false, x, y, 0.168, 0.012, 0.002);
  }
  for (const side of [-1, 1]) {
    // three lapped plates on the left shoulder, one on the right
    const layers = side > 0 ? [[0.165, 0.175, 1.15], [0.205, 0.13, 1.05], [0.235, 0.085, 0.95]] : [[0.17, 0.165, 0.9]];
    for (const [x, y, k] of layers) {
      const plate = [[-0.085, -0.03], [-0.06, 0.04], [0, 0.065], [0.065, 0.035], [0.088, -0.035], [0, -0.055]].map(([px, py]) => [px * k, py * k] as const);
      panel("chest", plate, base, false, side * x * f, y, 0.085, 0.016, 0.016, side * -0.3);
      panel("chest", [[-0.075 * k, -0.01], [0.078 * k, -0.012], [0.07 * k, 0.008], [-0.068 * k, 0.01]], trim, false, side * x * f, y - 0.035 * k, 0.102, 0.006, 0.012, side * -0.3);
    }
  }
  for (const side of ["L", "R"]) {
    add("arm" + side, lathe([[0, -0.29], [0.045, -0.29], [0.058, -0.25], [0.062, -0.12], [0.058, 0.02], [0.052, 0.06], [0, 0.06], [0, -0.29]], 8, 1.1), trim);
    add("arm" + side, lathe([[0, -0.2], [0.066, -0.2], [0.066, -0.13], [0, -0.13], [0, -0.2]], 8, 1.1), base);
  }
  // a belt with a bone buckle, and three hide flaps hanging from it in front
  add("hips", lathe([[0, 0.07], [0.17 * f, 0.07], [0.178 * f, 0.13], [0, 0.13], [0, 0.07]], 12, 0.82), trim);
  panel("hips", [[-0.028, -0.022], [0.028, -0.022], [0.028, 0.022], [-0.028, 0.022]], accent, false, 0, 0.1, 0.162, 0.012, 0.002);
  for (const x of [-0.085, 0, 0.085]) {
    panel("hips", [[-0.042, 0.09], [0.042, 0.09], [0.036, -0.08], [0, -0.115], [-0.036, -0.08]], x ? STRAP : base, false, x * f, 0, 0.15, 0.012, 0.008, x * 2);
  }
}
