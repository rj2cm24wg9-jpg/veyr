import type { ArmourLook } from "./rig.ts";
import type { ArmourKit } from "./bronze-armour.ts";
import { GOLD_COL, RUBY } from "./gold-armour.ts";

// The Jewelled Circlet: a slim gold band with a sapphire at the brow, rubies at the temples and three low points.
// Head only, and not a helm: the hair and hood stay. It is not one of ARMOUR_STYLES, which are whole five-piece sets.

export const SAPPHIRE = 0x2f6fe0;

export function circletParts({ add, panel, lathe }: ArmourKit, a: ArmourLook) {
  if (a.head !== "circlet") return;
  const z = -0.02, y = 0.112, r = 0.102, deep = 1.05;
  add("head", lathe([[r - 0.01, y - 0.011], [r, y - 0.011], [r, y + 0.011], [r - 0.01, y + 0.011], [r - 0.01, y - 0.011]], 16, deep).translate(0, 0, z), GOLD_COL.base);
  const gem = (s: number) => [[0, -s * 1.3], [s, 0], [0, s * 1.3], [-s, 0]] as const;
  const on = (t: number, out: number) => [Math.sin(t) * (r + out), z + Math.cos(t) * (r * deep + out)] as const;
  for (const [t, size, color] of [[0, 0.019, SAPPHIRE], [1.2, 0.013, RUBY], [-1.2, 0.013, RUBY]] as const) {
    const [x, gz] = on(t, 0.006);
    panel("head", gem(size), color, false, x, y + 0.004, gz, 0.012, 0.002, t);
  }
  for (const [t, h] of [[0, 0.048], [0.45, 0.03], [-0.45, 0.03]] as const) {
    const [x, gz] = on(t, -0.004);
    panel("head", [[-0.016, 0], [0.016, 0], [0, h]], GOLD_COL.base, false, x, y + 0.008, gz, 0.006, 0.001, t);
  }
}
