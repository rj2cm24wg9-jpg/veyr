import type * as THREE from "three";
import type { ArmourLook } from "./rig.ts";

// The Bronze set (tier 3, forged at home): a crested cap, a coat of overlapping scales, a skirt of strips and tall
// greaves, over dark leather. Gloves and boots are the shared shapes in bronze. Kept here so rig.ts only hooks it in.

export const BRONZE_COL = { base: 0xa9783c, trim: 0x5f7a66, accent: 0xd2ab62 };
export const BRONZE_LEATHER = 0x4a3222;

/** The shape helpers of rig.ts armourParts. Nothing here is flagged metal: with nothing to reflect it renders black. */
export type ArmourKit = {
  add: (bone: string, geo: THREE.BufferGeometry, color: number, metal?: boolean) => void;
  panel: (bone: string, outline: readonly (readonly [number, number])[], color: number, metal: boolean, x: number, y: number, z: number, thickness?: number, bow?: number, yaw?: number, roll?: number) => void;
  lathe: (profile: readonly (readonly [number, number])[], segments?: number, zScale?: number) => THREE.BufferGeometry;
};

/** The bronze-only pieces. Called after the shared shapes, which skip bronze's head and legs and give it no pauldrons. */
export function bronzeParts({ add, panel, lathe }: ArmourKit, a: ArmourLook, f: number) {
  const { base, trim, accent } = BRONZE_COL;
  if (a.head === "bronze") {
    const z = -0.033;
    add("head", lathe([[0, 0.195], [0.05, 0.182], [0.092, 0.156], [0.108, 0.125], [0.106, 0.108], [0, 0.108]], 12, 1.16).translate(0, 0, z), base);
    add("head", lathe([[0, 0.104], [0.113, 0.104], [0.113, 0.126], [0, 0.126]], 12, 1.16).translate(0, 0, z), trim);
    // the crest, front to back, and a guard down each cheek
    add("head", lathe([[0, 0.17], [0.012, 0.18], [0.012, 0.225], [0, 0.245]], 6, 8).translate(0, 0, z), accent);
    for (const side of [-1, 1]) panel("head", [[-0.028, -0.06], [0.004, -0.075], [0.028, -0.02], [0.028, 0.045], [-0.028, 0.045]], base, false, side * 0.098, 0.07, 0.02, 0.008, 0.008, side * 1.25);
  }
  if (a.chest === "bronze") {
    // scales over breast and back, each row lapping the one below, alternately lit
    // two rows over breast and back, then two more hung on the waist band (rig.ts), which stands proud of the chest
    const scale = [[-0.031, 0.026], [0.031, 0.026], [0.029, -0.014], [0, -0.042], [-0.029, -0.014]] as const;
    for (const face of [1, -1]) for (let row = 0; row < 2; row++) {
      const n = row % 2 ? 4 : 5;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.064 * f, lift = 0.15 + row * 0.018 - Math.abs(x) * 0.22;
        panel("chest", scale, (i + row) % 2 ? accent : base, false, x, 0.125 - row * 0.062, face * lift * (face < 0 ? 0.92 : 1), 0.007, 0.006, face < 0 ? Math.PI : 0);
      }
    }
    for (let row = 0; row < 2; row++) for (let i = 0; i < 5 - row; i++) {
      const t = (i - (4 - row) / 2) * 0.27, r = 0.226 - row * 0.005;
      panel("spine", scale, (i + row) % 2 ? base : accent, false, Math.sin(t) * r, 0.175 - row * 0.062, Math.cos(t) * r * 1.06, 0.007, 0.006, t);
    }
  }
  if (a.legs !== "bronze") return;
  add("hips", lathe([[0, 0.13], [0.152 * f, 0.13], [0.18 * f, 0.08], [0.196 * f, -0.04], [0, -0.04]], 12, 0.8), BRONZE_LEATHER);
  // the skirt of strips, all round
  for (let i = 0; i < 10; i++) {
    const t = (i / 10) * Math.PI * 2, x = Math.sin(t) * 0.188 * f, z = Math.cos(t) * 0.152;
    panel("hips", [[-0.042, 0.06], [0.042, 0.06], [0.042, -0.12], [0, -0.16], [-0.042, -0.12]], i % 2 ? base : BRONZE_LEATHER, false, x, -0.075, z, 0.008, 0.004, t);
  }
  for (const side of ["L", "R"]) {
    add("thigh" + side, lathe([[0, 0.005], [0.073 * f, 0.005], [0.09 * f, -0.045], [0.084 * f, -0.22], [0.068 * f, -0.32], [0, -0.32]], 8, 1.15), BRONZE_LEATHER);
    add("shin" + side, lathe([[0, 0.04], [0.05 * f, 0.035], [0.066 * f, -0.02], [0.064 * f, -0.1], [0.048 * f, -0.27], [0.043 * f, -0.33], [0, -0.33]], 8, 1.14), base);
    panel("shin" + side, [[-0.04, -0.02], [0, 0.05], [0.04, -0.02], [0.024, -0.06], [-0.024, -0.06]], accent, false, 0, 0.02, 0.074, 0.006, 0.006);
  }
}
