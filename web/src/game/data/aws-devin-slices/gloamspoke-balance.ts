/**
 * PROPOSAL — Gloamspoke Elite Balance Data
 *
 * This is PROPOSAL data only, not wired into the game engine.
 * Awaiting main-lane approval before integration.
 * Do not treat this as canon or ship-ready content.
 */

export const GLOAMSPOKE_BALANCE = {
  id: "gloamspoke",
  proposal: true,

  /** Hit-points when fought solo. */
  soloHp: 4200,
  /** Extra HP added per additional player in co-op. */
  coopHpPerExtraPlayer: 1400,

  phases: [
    {
      name: "Duskwarden's Vigil",
      hpFraction: 1,
      damageMultiplier: 1,
      speedMultiplier: 0.8,
    },
    {
      name: "Hollow Litany",
      hpFraction: 0.6,
      damageMultiplier: 1.3,
      speedMultiplier: 1.0,
    },
    {
      name: "Ashen Unraveling",
      hpFraction: 0.25,
      damageMultiplier: 1.7,
      speedMultiplier: 1.3,
    },
  ],
} as const;
