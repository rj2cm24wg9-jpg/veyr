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

/** `ago` is how many seconds since it broke, when that is known. */
export const settled = (left: number, max: number, now: number, ago = 0): SeamLook => ({
  lumps: lumpsFor(left, max), before: lumpsFor(left, max), stage: left > 0 ? "whole" : "spent",
  // found already broken: its regrowth picks up where it was, and its burst is never played again
  since: now - (left > 0 ? LONG_AGO : Math.max(SPENT_PLAYED, ago)),
});
/** A broken seam's burst is over by now, and its first sprout is still to come. */
export const SPENT_PLAYED = 3;

/** Was this a blow just landed, not a saved state being read or a seam returning? */
export const struck = (from: number, to: number) => to < from && from - to <= BLOW;

/** The look after the hits left go from `from` to `to`. */
export function changed(look: SeamLook, from: number, to: number, max: number, now: number, ago = 0): SeamLook {
  if (!struck(from, to)) return to < from ? settled(to, max, now, ago) : { lumps: lumpsFor(to, max), before: look.lumps, since: now, stage: "whole" };
  return { lumps: lumpsFor(to, max), before: look.lumps, since: now, stage: to > 0 ? "whole" : "spent" };
}

/** Sprouts showing in the rubble `age` seconds after the break, of a seam that takes `respawn` seconds: 0 to 8. */
export const sproutsAt = (age: number, respawn: number) =>
  age < SPENT_PLAYED ? 0 : Math.min(LUMPS, Math.floor(((age - SPENT_PLAYED) / (respawn - SPENT_PLAYED)) * LUMPS) + 1);

/** The rubble's height in metres: just broken, and fully regrown. Nobody is stopped by it, so it stays below the waist. */
export const HEAP_LOW = 0.42, HEAP_GROWN = 0.95;

/** How high the rubble stands `age` seconds after the break: a step up with every sprout. */
export function heapAt(age: number, respawn: number): number {
  const turns = Math.max(0, (age - SPENT_PLAYED) / ((respawn - SPENT_PLAYED) / LUMPS)), into = Math.min(1, (turns % 1) / 0.2);
  const grown = Math.min(1, (Math.floor(turns) + into * into * (3 - 2 * into)) / LUMPS);
  return HEAP_LOW + (HEAP_GROWN - HEAP_LOW) * grown;
}

/** How hard a rock is, 0 to 1, from the blows it takes: loose stone 0, the deepest ores 1. */
export const temper = (hits: number) => Math.max(0, Math.min(1, (hits - 3) / 4));
