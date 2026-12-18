/**
 * What opening a cache or chest looks like, by what is inside. Pure data so the tests can hold it; Game.ts plays
 * it with the shared spark pool and the pooled flashes (no new meshes, materials or programs).
 *
 * Gold sparks burst from the box as the lid swings; crowns arc up and fall back as heavy gold flecks, more for a
 * fatter purse; gems flash in their own colour; a ring runs out across the ground; and for a moment after, a
 * column of slow motes rises from the open lid. Richer chests do all of it a little louder.
 */
import { ORES } from "../data/mining.ts";
import type { Burst } from "./miningfx.ts";
import { mixHex } from "./miningfx.ts";

export type Loot = readonly (readonly [string, number])[];
export type ChestFx = {
  burst: Burst;
  /** crowns thrown up and falling back; null when there are none */
  coins: Burst | null;
  /** one flash per gem kind, in that gem's colour */
  gems: Burst[];
  ring: { color: number; radius: number; life: number };
  /** motes rising from the open lid for `seconds`, `rate` a second */
  shaft: { seconds: number; rate: number; color: number };
};

const GOLD = 0xffd98a;
const gemColor = (id: string): number | null => {
  for (const o of Object.values(ORES)) if (o.item === id && id.startsWith("gem_")) return o.color;
  return null;
};

/** 0 for a handful of bandages up to 1 for a deep cache: crowns, gems and the sheer count of things */
export function chestRichness(loot: Loot): number {
  let crowns = 0, gems = 0, n = 0;
  for (const [id, k] of loot) {
    if (id === "coin_crown") crowns += k;
    else if (id.startsWith("gem_")) gems += k;
    else n += k;
  }
  return Math.min(1, crowns / 120 + gems * 0.15 + n * 0.02);
}

export function chestOpenFx(loot: Loot): ChestFx {
  const w = chestRichness(loot);
  const crowns = loot.reduce((s, [id, k]) => (id === "coin_crown" ? s + k : s), 0);
  const gems = [...new Set(loot.map(([id]) => gemColor(id)).filter((c): c is number => c !== null))];
  return {
    burst: { n: Math.round(18 + 16 * w), speed: 3 + w, color: GOLD, life: 0.9, size: 0.18, up: 3, grav: 1 },
    coins: crowns > 0
      ? { n: Math.min(24, 4 + Math.round(crowns / 6)), speed: 2.2, color: 0xffc845, life: 1.1, size: 0.13, up: 4.2, grav: 9 }
      : null,
    gems: gems.map((c) => ({ n: 8 + Math.round(6 * w), speed: 2.6, color: mixHex(c, 0xffffff, 0.25), life: 1.0, size: 0.16, up: 2.6, grav: 2 })),
    ring: { color: mixHex(GOLD, 0xffffff, 0.3), radius: 1.4 + 1.2 * w, life: 0.6 },
    shaft: { seconds: 1.2 + 0.8 * w, rate: 14 + 12 * w, color: 0xffe6b0 },
  };
}
