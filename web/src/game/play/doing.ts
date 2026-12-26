/**
 * The job another player is at, or "" for none, told by how long the action lasts: every job is sent as "gather", and Game
 * gives each its own time (rules.ts chopSeconds for an axe, 0.7 for a pick, 0.62 or less by hand, 1.1 to pull someone up or
 * dress a kill, longer for the held revive). Crafting is a menu and sends nothing, so it cannot be shown.
 */
export function doing(action: string, dur: number): string {
  if (action !== "gather") return "";
  const is = (s: number) => Math.abs(dur - s) < 0.005;
  if (is(0.7)) return "Mining";
  if (is(1.2) || is(0.9) || is(0.68)) return "Chopping";
  if (is(1.1) || dur >= 2.5) return "Tending";
  return dur < 0.66 ? "Gathering" : "";
}

/**
 * What the tag over another player reads: being down comes first, then having just been helped up, then a fight, then the
 * job in hand, which they have left once they are on the move.
 */
export const tagSays = (down: boolean, upFor: number, busyFor: number, job: string, fighting = false, moving = false) =>
  down ? "Needs help" : upFor > 0 ? "Up again" : fighting ? "Fighting" : !moving && busyFor > 0 ? job : "";

/** True when someone who was down at (fx, fz) has risen there, so was helped up, not woken somewhere else. */
export const gotUp = (fx: number | null, fz: number | null, x: number, z: number) => fx !== null && fz !== null && Math.hypot(x - fx, z - fz) < 3;

/** Radians from the way the camera looks (fx, fz) to someone (dx, dz) away: 0 ahead, positive to the right. */
export const bearing = (dx: number, dz: number, fx: number, fz: number) => Math.atan2(dz * fx - dx * fz, dx * fx + dz * fz);

/** What the marker for a partner out of sight says: their tag if they have one, else whether they are in a fight or on the move. */
export const cueSays = (tag: string, fighting: boolean, moving: boolean) => tag || (fighting ? "Fighting" : moving ? "Travelling" : "");

/** a box on screen, in the overlay's own pixels */
export type Box = { l: number; r: number; t: number; b: number };

/**
 * Where a nameplate's bottom edge goes. The plate is `wide` across, centred on `x`, and reaches `tall` above its bottom `y`
 * (the tag included). Where the objective banner would cover any of it, it hangs just under the banner instead. Where it
 * would then print over somebody's name label, it moves the shorter way, just above or just under, to clear ground; never
 * in behind the rest of the HUD, where it would trade one thing hiding it for another.
 */
export function plateY(x: number, y: number, wide: number, tall: number, banner: Box | null, labels: readonly Box[] = [], hud: readonly Box[] = []) {
  const covers = (b: Box, at: number) => x + wide / 2 > b.l && x - wide / 2 < b.r && at - tall < b.b && at > b.t;
  const base = banner && covers(banner, y) ? banner.b + 2 + tall : y;
  if (!labels.some((l) => covers(l, base))) return base;
  let best: number | null = null;
  // the nearest spot just past the edge of anything in the way that is itself clear of all of it
  const taken = banner ? [...labels, ...hud, banner] : [...labels, ...hud];
  for (const b of taken)
    for (const at of [b.t - 2, b.b + 2 + tall])
      if (at >= tall && !taken.some((o) => covers(o, at)) && (best === null || Math.abs(at - base) < Math.abs(best - base))) best = at;
  return best ?? base;
}

/** Seconds their tag reads Crafting after they make something. */
export const CRAFT_SHOWS = 3;

/** True when their count of things crafted has gone up. The first count heard is where they started, not something made. */
export const crafted = (was: number | null, now: number | undefined) => was !== null && now !== undefined && now > was;
