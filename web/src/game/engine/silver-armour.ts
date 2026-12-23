import type { ArmourLook } from "./rig.ts";
import type { ArmourKit } from "./bronze-armour.ts";

// The Silver set (tier 5, forged at home): a winged helm, moon-pale plate over violet cloth, gold edges and a crescent.
// Gloves and boots are the shared shapes in silver. Kept here so rig.ts only hooks it in.

export const SILVER_COL = { base: 0xd9d5e8, trim: 0x4b3f72, accent: 0xc9a24a };

/** The silver-only pieces. Called after the shared shapes, which skip silver's head and legs and give it no pauldrons. */
export function silverParts({ add, panel, lathe }: ArmourKit, a: ArmourLook, f: number) {
  const { base, trim, accent } = SILVER_COL;
  if (a.head === "silver") {
    const z = -0.033;
    add("head", lathe([[0, 0.2], [0.055, 0.19], [0.095, 0.162], [0.11, 0.126], [0.108, 0.11], [0, 0.11]], 12, 1.16).translate(0, 0, z), base);
    add("head", lathe([[0, 0.104], [0.115, 0.104], [0.115, 0.124], [0, 0.124]], 12, 1.16).translate(0, 0, z), accent);
    // a wing swept up and back from each temple
    for (const side of [-1, 1]) for (const [dy, len] of [[0, 0.15], [-0.028, 0.11]] as const)
      panel("head", [[-0.02, -0.012], [0.02, 0.02], [len * 0.6, 0.085], [len, 0.13], [len * 0.5, 0.035], [0.03, -0.022]], base, false, side * 0.116, 0.115 + dy, 0.01, 0.008, 0.002, Math.PI / 2);
  }
  if (a.chest === "silver") {
    // a gold belt on the violet waist band (rig.ts), and a crescent on the breast
    for (let i = -3; i <= 3; i++) {
      const t = i * 0.26;
      panel("spine", [[-0.033, -0.016], [0.033, -0.016], [0.033, 0.016], [-0.033, 0.016]], accent, false, Math.sin(t) * 0.23, 0.06, Math.cos(t) * 0.243, 0.008, 0.004, t);
    }
    panel("chest", [[-0.07, 0.035], [-0.05, -0.02], [0, -0.045], [0.05, -0.02], [0.07, 0.035], [0.035, -0.002], [0, -0.012], [-0.035, -0.002]], accent, false, 0, 0.09, 0.15, 0.008, 0.004);
    for (const side of [-1, 1]) for (const [y, w, tint] of [[0.175, 0.1, base], [0.12, 0.085, base], [0.085, 0.085, accent]] as const)
      panel("chest", [[-w, -0.02], [-w * 0.7, 0.03], [0, 0.05], [w * 0.7, 0.03], [w, -0.02], [0, -0.008]], tint, false, side * 0.17 * f, y, 0.088 - (tint === accent ? 0.004 : 0), tint === accent ? 0.006 : 0.012, 0.012, side * -0.28);
  }
  if (a.legs !== "silver") return;
  add("hips", lathe([[0, 0.13], [0.152 * f, 0.13], [0.182 * f, 0.075], [0.198 * f, -0.05], [0, -0.05]], 12, 0.8), base);
  // a violet tabard, edged in gold, front and back
  for (const [z, yaw] of [[0.172, 0], [-0.138, Math.PI]] as const) {
    panel("hips", [[-0.085, 0.09], [0.085, 0.09], [0.1, -0.2], [0, -0.26], [-0.1, -0.2]], trim, false, 0, -0.02, z, 0.008, 0.006, yaw);
    panel("hips", [[-0.1, -0.2], [0, -0.26], [0.1, -0.2], [0.098, -0.175], [0, -0.232], [-0.098, -0.175]], accent, false, 0, -0.02, z * 1.04, 0.008, 0.006, yaw);
  }
  for (const side of ["L", "R"]) {
    add("thigh" + side, lathe([[0, 0.005], [0.074 * f, 0.005], [0.092 * f, -0.045], [0.084 * f, -0.22], [0.066 * f, -0.33], [0, -0.33]], 8, 1.15), base);
    add("shin" + side, lathe([[0, 0.045], [0.05 * f, 0.04], [0.068 * f, -0.02], [0.062 * f, -0.12], [0.046 * f, -0.28], [0.043 * f, -0.33], [0, -0.33]], 8, 1.14), base);
    add("shin" + side, lathe([[0, 0.028], [0.066 * f, 0.028], [0.07 * f, 0.004], [0, 0.004]], 8, 1.2), accent);
  }
}
