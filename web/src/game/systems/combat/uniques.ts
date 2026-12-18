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

/** PROG-02: the deep bosses' uniques. */
export const UNDERTOW = { id: "wpn_tidecaller", heal: 16 } as const;
export const REGROWTH = { id: "wpn_manythroat", heal: 24 } as const;
export const THICK_HIDE = { id: "wpn_ursine_maul", taken: 0.9 } as const;
export const VENOM = { id: "wpn_broodfang", every: 5 } as const;
export const TRAMPLE = { id: "wpn_tuskbreaker", heavy: 1.2 } as const;
export const WYRMFIRE = { id: "wpn_wyrmfang", heavy: 1.15 } as const;

/** Health a kill with `weaponId` gives back, on top of any talent. */
export function uniqueKillHeal(weaponId: string): number {
  return weaponId === SOUL_HARVEST.id ? SOUL_HARVEST.heal : weaponId === UNDERTOW.id ? UNDERTOW.heal : weaponId === REGROWTH.id ? REGROWTH.heal : 0;
}

/** Damage factor a unique adds to its own swing (Trample, Wyrmfire: heavy swings only). */
export function uniqueSwing(weaponId: string, heavy: boolean): number {
  if (!heavy) return 1;
  return weaponId === TRAMPLE.id ? TRAMPLE.heavy : weaponId === WYRMFIRE.id ? WYRMFIRE.heavy : 1;
}

/** Factor on blows taken while this weapon is in hand (Thick Hide). */
export function uniqueTaken(weaponId: string): number {
  return weaponId === THICK_HIDE.id ? THICK_HIDE.taken : 1;
}

/** Venom: the `n`th connecting hit of a chain (1-based) lands twice when it is a multiple of five. */
export function uniqueDouble(weaponId: string, n: number): boolean {
  return weaponId === VENOM.id && n > 0 && n % VENOM.every === 0;
}
