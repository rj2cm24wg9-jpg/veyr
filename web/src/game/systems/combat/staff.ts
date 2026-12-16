/**
 * The mage pathway: five staffs, each a tier up the same road (ash, oak, ironwood, amethyst, grave iron).
 * A staff in the main hand changes how Ember is cast: hotter, cheaper in breath, quicker again. Without one,
 * Ember is cast exactly as before (`EMBER_BASE`). Pure data and rules, read by `Game.ts` in `castEmber` and the
 * bolt that follows; the staffs themselves are ordinary weapons in `data/items.ts`, crafted at the bench (the
 * first two) and the enchanter's lectern (the rest), each at a character level.
 *
 * The first id, `wpn_ash_staff`, is the one PR #83 (bow and staff families) reserved for its held model, so
 * the ash staff picks up that model and the cast pose the day both land.
 */

export type EmberCast = {
  /** multiplier on Ember's fire damage (on top of the Ember talents) */
  power: number;
  /** breath spent per cast */
  cost: number;
  /** seconds before the next cast */
  cd: number;
};

export type StaffTier = EmberCast & { id: string; tier: number; level: number };

/** Ember with no staff in hand: the old numbers. */
export const EMBER_BASE: EmberCast = { power: 1, cost: 8, cd: 0.6 };

export const STAFF_TIERS: readonly StaffTier[] = [
  { id: "wpn_ash_staff", tier: 1, level: 3, power: 1.15, cost: 8, cd: 0.6 },
  { id: "wpn_oak_staff", tier: 2, level: 6, power: 1.3, cost: 7, cd: 0.55 },
  { id: "wpn_ironwood_staff", tier: 3, level: 9, power: 1.5, cost: 7, cd: 0.5 },
  { id: "wpn_amethyst_staff", tier: 4, level: 12, power: 1.75, cost: 6, cd: 0.45 },
  { id: "wpn_grave_staff", tier: 5, level: 15, power: 2, cost: 6, cd: 0.4 },
];

const BY_ID = new Map(STAFF_TIERS.map((s) => [s.id, s]));

export function staffTier(id: string | null | undefined): StaffTier | null {
  return (id && BY_ID.get(id)) || null;
}

/** How Ember is cast with this main-hand weapon (any non-staff, or none, casts as before). */
export function emberCast(mainId: string | null | undefined): EmberCast {
  const s = staffTier(mainId);
  return s ? { power: s.power, cost: s.cost, cd: s.cd } : EMBER_BASE;
}

/** Ember's fire damage: the base 14, the talents' multiplier, the staff's. */
export function emberDamage(talentMult: number, mainId: string | null | undefined): number {
  return Math.round(14 * talentMult * emberCast(mainId).power);
}
