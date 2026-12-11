/**
 * Poise and stagger (CB-03): a foe reels when its poise is broken, not at random.
 *
 * Pure rules, no game state: `play/mobs.ts` and the boss modules own a `Poise` per foe and call
 * `poiseHit` with the blow's class. Numbers come from gameplay design §13.4 rule 5:
 *
 *   foe                     light hits  heavy hits
 *   wolf, goblin               1           (any heavy: 1)
 *   bandit, drowned            2           1
 *   black guard                3           2
 *   keep knight, undead knight 5           3
 *
 * Mace and greatsword deal +60% poise. Bosses have no poise bar (they use immunity windows,
 * MP design §4.5). Poise never changes damage: it only decides *when* a foe is staggered.
 * Poise regenerates after 3 s without a poise blow. A stagger refills the bar.
 *
 * Not wired into `Mob` yet: `mobs.ts` is owned by the AI lane. `Mob.takeHit` keeps its current
 * rule (a heavy staggers unless hyper-armoured) until the wire-up is accepted behind
 * `veyrmarch.ff.poise`; this module is the data and the rules it will call.
 */

/** Poise for a foe kind, as hits to break. */
export type PoiseDef = { light: number; heavy: number };

export const POISE: Record<string, PoiseDef> = {
  wolf: { light: 1, heavy: 1 },
  goblin: { light: 1, heavy: 1 },
  bandit: { light: 2, heavy: 1 },
  drowned: { light: 2, heavy: 1 },
  black_guard: { light: 3, heavy: 2 },
  keep_knight: { light: 5, heavy: 3 },
  undead_knight: { light: 5, heavy: 3 },
};

/** Bits of poise in a full bar. A light hit takes `BAR / def.light`, a heavy `BAR / def.heavy`. */
export const BAR = 600;
/** Seconds without a poise blow before the bar refills. */
export const REGEN_AFTER = 3;
/** Fraction of a full bar regained per second once regeneration starts. */
export const REGEN_RATE = 0.5;
/** Poise multiplier of weapon families that break guards (§13.4). */
export const FAMILY_POISE: Record<string, number> = { mace: 1.6, greatsword: 1.6 };

export type Poise = { cur: number; max: number; since: number; def: PoiseDef };

/** A fresh bar for a foe kind; null for a kind with no poise (bosses, or any kind not in the table: they keep the old rule). */
export function poiseFor(kind: string): Poise | null {
  const def = POISE[kind];
  return def ? { cur: BAR, max: BAR, since: REGEN_AFTER, def } : null;
}

export type PoiseBlow = {
  heavy: boolean;
  /** weapon family, for the +60% of maces and greatswords */
  family?: string;
  /** the foe is in a hyper-armoured part of its action: poise drains but the bar cannot break */
  armoured?: boolean;
};

/** Poise one blow takes from a bar. */
export function poiseDamage(p: Poise, b: PoiseBlow): number {
  const hits = b.heavy ? p.def.heavy : p.def.light;
  return (p.max / hits) * (FAMILY_POISE[b.family ?? ""] ?? 1);
}

/**
 * Apply a blow. Returns whether it broke the bar (the foe should stagger). A broken bar refills
 * at once, so the next stagger needs a full set of blows again. An armoured foe keeps 1 poise
 * rather than breaking.
 */
export function poiseHit(p: Poise, b: PoiseBlow): boolean {
  p.since = 0;
  p.cur -= poiseDamage(p, b);
  if (p.cur > 1e-6) return false;
  if (b.armoured) {
    p.cur = 1;
    return false;
  }
  p.cur = p.max;
  return true;
}

/** Advance a bar by `dt` seconds. */
export function poiseTick(p: Poise, dt: number) {
  p.since += dt;
  if (p.since > REGEN_AFTER && p.cur < p.max) p.cur = Math.min(p.max, p.cur + p.max * REGEN_RATE * Math.min(dt, p.since - REGEN_AFTER));
}

/** Hits of a class a foe takes to break from a full bar (for tests and tooltips). */
export function hitsToBreak(kind: string, heavy: boolean, family?: string): number | null {
  const p = poiseFor(kind);
  if (!p) return null;
  let n = 0;
  while (n < 100) {
    n++;
    if (poiseHit(p, { heavy, family })) return n;
  }
  return null;
}
