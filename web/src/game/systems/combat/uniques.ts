/**
 * Boss uniques keep the promise on their card. Smacko and Finlay's Longsword have their rules in
 * the swing itself (Game.ts); the three here were text only until BOSS-UNIQUE-01:
 *
 *  - Cookie's Blade, "Lullaby: hits sometimes leave foes dizzy."
 *  - Bram's Thorn Maul, "Rootbound: heavy swings sometimes root foes where they stand."
 *  - Grave King's Blade, "Soul Harvest: each kill restores 12 health."
 *
 * Pure numbers and decisions, so the rule is tested without a scene. A dizzy or rooted foe is
 * held with the same stagger every foe already has (bigger foes shrug it off sooner, `reel`).
 */

export type UniqueProc = {
  /** seconds the foe is held, before the foe's own `reel` factor */
  hold: number;
  /** the word over the foe's head */
  word: string;
};

export const LULLABY = { id: "wpn_cookie_blade", chance: 0.2, hold: 0.9, word: "Dizzy" } as const;
export const ROOTBOUND = { id: "wpn_bram_maul", chance: 0.4, hold: 2.2, word: "Rooted" } as const;
export const SOUL_HARVEST = { id: "wpn_grave_blade", heal: 12 } as const;

/**
 * What a connecting blow from `weaponId` does beyond its damage. `roll` is one draw in [0, 1).
 * Lullaby can land on any blow; Rootbound only on a heavy swing.
 */
export function uniqueOnHit(weaponId: string, heavy: boolean, roll: number): UniqueProc | null {
  if (weaponId === LULLABY.id && roll < LULLABY.chance) return { hold: LULLABY.hold, word: LULLABY.word };
  if (weaponId === ROOTBOUND.id && heavy && roll < ROOTBOUND.chance) return { hold: ROOTBOUND.hold, word: ROOTBOUND.word };
  return null;
}

/** Health a kill with `weaponId` gives back, on top of any talent. */
export function uniqueKillHeal(weaponId: string): number {
  return weaponId === SOUL_HARVEST.id ? SOUL_HARVEST.heal : 0;
}
