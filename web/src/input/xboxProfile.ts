import type { Tier } from "../game/engine/gfx.ts";
import { PIXELS, type Console } from "./platform.ts";

/**
 * What each console is held to. A Dev Mode package marked as a Game gets 5 GB in the foreground (an App 1 GB); Edge's own
 * limit on the console is not published, so the memory figures here stay far under either.
 *
 * The budgets are targets the diagnostic overlay compares against, not limits the game enforces, and none has been
 * measured on a console yet. `pixels` is enforced: the most pixels drawn in the world, whichever preset is picked.
 */
export type Budget = { calls: number; tris: number; texMB: number; geoMB: number; heapMB: number };
export const XBOX_PROFILE: Record<Console, { pixels: number; budget: Budget }> = {
  seriesx: { pixels: PIXELS.high, budget: { calls: 900, tris: 2_500_000, texMB: 1024, geoMB: 256, heapMB: 1024 } },
  seriess: { pixels: PIXELS.medium, budget: { calls: 600, tris: 1_200_000, texMB: 640, geoMB: 192, heapMB: 768 } },
  // One S and One: Low's own draw and triangle budget would be the aim, but Low on a television sees what Low sees anywhere
  one: { pixels: PIXELS.low, budget: { calls: 300, tris: 600_000, texMB: 384, geoMB: 128, heapMB: 512 } },
};

/** The preset's pixel budget, held to the console's ceiling: High picked on a Series S draws no more than 1080p. */
export const xboxPixels = (console: Console, tier: Tier) => Math.min(PIXELS[tier], XBOX_PROFILE[console].pixels);

/** The names of the budgets a reading is over. Readings the browser will not give (null) are never over. */
export function overBudget(console: Console, now: { [K in keyof Budget]: number | null }): (keyof Budget)[] {
  const b = XBOX_PROFILE[console].budget;
  return (Object.keys(b) as (keyof Budget)[]).filter((k) => (now[k] ?? 0) > b[k]);
}
