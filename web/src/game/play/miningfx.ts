/**
 * What a pick strike on a seam looks like, by ore. Pure data so the tests can hold it; Game.ts plays it
 * with the shared dust and spark pools and the pooled flashes, so it adds no meshes, materials or programs.
 *
 * A strike reads in three layers: rock dust (the ore's colour greyed toward stone), sparks (steel on rock,
 * warming toward the ore's colour as the tier rises) and, for gems and the deep metals, a few slow motes of
 * the ore's own shine that hang in the air after the hit. The blow itself is a short vertical arc. When the
 * seam gives way the dust doubles and a ring runs out across the floor.
 */
import { ORES, type Ore } from "../data/mining.ts";

export type Burst = { n: number; speed: number; color: number; life: number; size: number; up: number; grav: number; drag?: number };
export type StrikeFx = {
  dust: Burst;
  sparks: Burst;
  /** motes of the ore's shine; null for plain rock and the common metals */
  glint: Burst | null;
  arc: { color: number; radius: number };
  /** only when the seam gives way */
  ring: { color: number; radius: number; life: number } | null;
  shake: number;
};

const GEMS: ReadonlySet<Ore> = new Set(["amethyst", "sapphire", "ruby"]);
const STONE = 0x8a8278, STEEL = 0xffe0b0;

/** a + (b - a) * t per channel */
export function mixHex(a: number, b: number, t: number) {
  const k = Math.max(0, Math.min(1, t));
  const ch = (s: number) => {
    const x = (a >> s) & 255, y = (b >> s) & 255;
    return Math.round(x + (y - x) * k) << s;
  };
  return ch(16) | ch(8) | ch(0);
}

export function strikeFx(ore: Ore, final = false): StrikeFx {
  const o = ORES[ore];
  // 0 for the tier-2 ores up to 1 for grave iron
  const w = Math.max(0, Math.min(1, (o.tier - 2) / 5));
  const gem = GEMS.has(ore);
  const dustN = Math.round((14 + 8 * w) * (final ? 1.8 : 1));
  return {
    dust: { n: dustN, speed: final ? 5 : 4, color: mixHex(o.color, STONE, 0.45), life: final ? 0.85 : 0.65, size: final ? 0.2 : 0.16, up: final ? 3.8 : 2.8, grav: final ? 9 : 10 },
    sparks: { n: Math.round(8 + 10 * w), speed: 4 + 2 * w, color: mixHex(STEEL, o.color, 0.15 + 0.35 * w), life: 0.28 + 0.1 * w, size: 0.11, up: 2, grav: 6 },
    glint: gem || o.tier >= 4
      ? { n: Math.round((gem ? 6 : 3) + 5 * w + (final ? 6 : 0)), speed: 1.2, color: mixHex(o.color, 0xffffff, 0.3), life: 1.1, size: 0.13, up: 0.9, grav: -0.4, drag: 1.2 }
      : null,
    arc: { color: mixHex(o.color, 0xffffff, 0.55), radius: 0.45 + 0.2 * w },
    ring: final ? { color: mixHex(o.color, 0xffffff, 0.25), radius: 1.6 + w, life: 0.55 } : null,
    shake: (final ? 0.2 : 0.11) + 0.06 * w,
  };
}
