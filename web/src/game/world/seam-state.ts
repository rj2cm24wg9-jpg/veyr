/** What a seam shows for the hits it has left. Pure, so the tests can hold it; seam-rock.ts draws it. */
export const LUMPS = 8;
/** The most hits one blow can take (seamDamage). A bigger drop is a saved state being read, not a blow to play. */
const BLOW = 2;

export type SeamLook = {
  /** lumps of ore on the rock, and how many there were before the last change */
  lumps: number; before: number;
  /** seconds, on the drawing clock */
  since: number;
  stage: "whole" | "spent";
};
/** How long ago a change happened when there is nothing to play. */
export const LONG_AGO = 60;

/** Lumps still on the rock: every one while untouched, fewer with every blow, and at least one until it breaks. */
export function lumpsFor(left: number, max: number): number {
  if (left <= 0) return 0;
  return left >= max ? LUMPS : Math.max(1, Math.floor((LUMPS * left) / max));
}

export const settled = (left: number, max: number, now: number): SeamLook => ({
  lumps: lumpsFor(left, max), before: lumpsFor(left, max), stage: left > 0 ? "whole" : "spent",
  // a rock found already broken starts its regrowth from here: nothing on this side knows when it broke
  since: left > 0 ? now - LONG_AGO : now - SPENT_PLAYED,
});
/** A broken seam's burst is over by now, and its first sprout is still to come. */
export const SPENT_PLAYED = 3;

/** The look after the hits left go from `from` to `to`. */
export function changed(look: SeamLook, from: number, to: number, max: number, now: number): SeamLook {
  if (to < from && from - to > BLOW) return settled(to, max, now);
  return { lumps: lumpsFor(to, max), before: look.lumps, since: now, stage: to > 0 ? "whole" : "spent" };
}

/** Sprouts showing in the rubble `age` seconds after the break, of a seam that takes `respawn` seconds: 0 to 8. */
export const sproutsAt = (age: number, respawn: number) =>
  age < SPENT_PLAYED ? 0 : Math.min(LUMPS, Math.floor(((age - SPENT_PLAYED) / (respawn - SPENT_PLAYED)) * LUMPS) + 1);
