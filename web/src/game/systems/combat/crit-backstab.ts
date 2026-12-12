/**
 * Crits break poise; backstabs (CB-14, gameplay design §13.3 and §13.4). Pure rules, read by `Game.ts`
 * and `Mob.takeHit` only behind `veyrmarch.ff.cb14` (off by default; flag off is exactly as before).
 *
 * - A critical blow is a poise hit: it takes poise as a heavy blow does, whatever swung it. A light
 *   crit therefore breaks a foe's bar as quickly as a heavy would. It needs `veyrmarch.ff.poise` on,
 *   because without poise a foe only reels from a heavy blow. Damage is never changed by this rule.
 * - A backstab on an unaware foe (idle, not yet aggroed, struck from behind) is a poise hit too, and
 *   hits `SNEAK_MUL` as hard for every family. The dagger's existing x2.0 backstab (CB-09,
 *   `BACKSTAB_MUL`) is reused, not repeated: it still applies to a dagger on any foe it catches from
 *   behind, and is never stacked with the sneak bonus.
 * - Foes that are aware (chasing, or already struck) keep the usual x1.25 opening from behind.
 * - Sustained DPS against an aware foe is unchanged: only a burst against a foe that has not noticed you.
 */
import { BACKSTAB_MUL } from "./dagger.ts";

/** What a non-dagger blow in the back of an unaware foe does (the usual opening is x1.25). */
export const SNEAK_MUL = 1.5;

export type FoeLook = { state: string; aggro: boolean };

/** Has the foe not noticed the player: standing idle, never struck or alerted. */
export const isUnaware = (f: FoeLook) => f.state === "idle" && !f.aggro;

/** Does this blow take poise as a heavy one does? A crit does, and so does a backstab on an unaware foe. */
export const hardPoise = (crit: boolean, backstab: boolean, unaware: boolean) => crit || (backstab && unaware);

/**
 * The opening multiplier of a blow with the flag on. `dagger` is the CB-09 dagger moveset being active:
 * its own backstab (x2.0) stands, else an unaware backstab is `SNEAK_MUL`, else the usual 1.25.
 */
export function openingMulFor(word: string, daggerMoveset: boolean, unaware: boolean): number {
  if (word === "Backstab" && daggerMoveset) return BACKSTAB_MUL;
  if (word === "Backstab" && unaware) return SNEAK_MUL;
  return 1.25;
}
