import * as THREE from "three";
import type { ArmourLook } from "./rig.ts";
import type { ArmourKit } from "./bronze-armour.ts";

// The Gilded set (tier 6, forged at home): a crowned helm, antique-gold plate with a ruby at the breast, crimson cloth
// and a short cloak. Gloves and boots are the shared shapes in gold. Kept here so rig.ts only hooks it in.

export const GOLD_COL = { base: 0xd8a62e, trim: 0x6e1822, accent: 0xf0dfae };
export const RUBY = 0xc2253a;

/** The gold-only pieces. Called after the shared shapes, which skip gold's head and legs and give it no pauldrons. */
export function goldParts({ add, panel, lathe }: ArmourKit, a: ArmourLook, f: number) {
  const { base, trim, accent } = GOLD_COL;
  if (a.head === "gold") {
    const z = -0.033;
    add("head", lathe([[0, 0.198], [0.06, 0.188], [0.096, 0.16], [0.11, 0.125], [0.108, 0.108], [0, 0.108]], 12, 1.16).translate(0, 0, z), base);
    add("head", lathe([[0, 0.102], [0.116, 0.102], [0.116, 0.128], [0, 0.128]], 12, 1.16).translate(0, 0, z), accent);
    // the crown: a ring of points, tallest at the brow
    for (let i = 0; i < 7; i++) {
      const t = (i / 7) * Math.PI * 2, h = i === 0 ? 0.1 : 0.072;
      panel("head", [[-0.022, 0], [0.022, 0], [0, h]], base, false, Math.sin(t) * 0.108, 0.125, z + Math.cos(t) * 0.125, 0.008, 0.002, t);
    }
    panel("head", [[0, -0.014], [0.012, 0], [0, 0.014], [-0.012, 0]], RUBY, false, 0, 0.115, z + 0.145, 0.008, 0.002);
  }
  if (a.chest === "gold") {
    panel("chest", [[0, -0.05], [0.04, 0], [0, 0.05], [-0.04, 0]], RUBY, false, 0, 0.085, 0.153, 0.01, 0.004);
    panel("chest", [[-0.12, 0.055], [0, 0.02], [0.12, 0.055], [0.11, 0.08], [0, 0.048], [-0.11, 0.08]], accent, false, 0, 0.095, 0.14, 0.007, 0.01);
    for (const side of [-1, 1]) for (const [y, w, tint] of [[0.19, 0.115, base], [0.145, 0.11, accent], [0.115, 0.1, base]] as const)
      panel("chest", [[-w, -0.03], [-w * 0.75, 0.035], [0, 0.065], [w * 0.75, 0.035], [w, -0.03], [0, -0.012]], tint, false, side * 0.18 * f, y, 0.086, 0.014, 0.016, side * -0.3);
    // a crimson sash across the gold waist band (rig.ts), which stands proud of the chest
    for (let i = -3; i <= 3; i++) {
      const t = i * 0.26;
      panel("spine", [[-0.033, -0.02], [0.033, -0.02], [0.033, 0.02], [-0.033, 0.02]], trim, false, Math.sin(t) * 0.23, 0.07, Math.cos(t) * 0.243, 0.008, 0.004, t);
    }
    // the half cloak, from the shoulders to the hips and hanging clear of the back, edged in gold
    const hang = (pts: readonly (readonly [number, number])[], depth: number, z: number, color: number) => add("chest",
      new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y - 0.19))), { depth, bevelEnabled: false }).rotateX(0.27).translate(0, 0.19, z), color);
    hang([[-0.15, 0.19], [0.15, 0.19], [0.21, -0.28], [0, -0.35], [-0.21, -0.28]], 0.01, -0.18, trim);
    hang([[-0.21, -0.28], [0, -0.35], [0.21, -0.28], [0.207, -0.245], [0, -0.312], [-0.207, -0.245]], 0.012, -0.188, base);
  }
  if (a.legs !== "gold") return;
  add("hips", lathe([[0, 0.13], [0.152 * f, 0.13], [0.18 * f, 0.08], [0.196 * f, -0.05], [0, -0.05]], 12, 0.8), trim);
  // a skirt of crimson and gold lappets all round
  for (let i = 0; i < 10; i++) {
    const t = (i / 10) * Math.PI * 2;
    panel("hips", [[-0.042, 0.06], [0.042, 0.06], [0.042, -0.13], [0, -0.17], [-0.042, -0.13]], i % 2 ? base : trim, false, Math.sin(t) * 0.188 * f, -0.075, Math.cos(t) * 0.153, 0.008, 0.004, t);
  }
  for (const side of ["L", "R"]) {
    add("thigh" + side, lathe([[0, 0.005], [0.074 * f, 0.005], [0.092 * f, -0.045], [0.084 * f, -0.22], [0.066 * f, -0.33], [0, -0.33]], 8, 1.15), base);
    add("shin" + side, lathe([[0, 0.045], [0.05 * f, 0.04], [0.07 * f, -0.02], [0.064 * f, -0.12], [0.046 * f, -0.28], [0.043 * f, -0.33], [0, -0.33]], 8, 1.14), base);
    add("shin" + side, lathe([[0, 0.03], [0.068 * f, 0.03], [0.072 * f, 0.004], [0, 0.004]], 8, 1.2), accent);
  }
}
