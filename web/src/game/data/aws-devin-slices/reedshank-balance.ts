/**
 * PROPOSAL — Reedshank Elite Balance Data
 * ----------------------------------------
 * This is PROPOSAL data only. It is NOT wired into the game and is
 * awaiting main-lane approval before any integration. Do not treat
 * these values as canon.
 */

export const REEDSHANK_BALANCE = {
  id: "reedshank" as const,
  proposal: true as const,

  /** Hit-points when fought solo. */
  soloHp: 4200,
  /** Extra HP added per additional player in co-op. */
  coopHpPerExtraPlayer: 1400,

  phases: [
    {
      name: "Marsh Vigil",
      hpFraction: 1,
      damageMultiplier: 1,
      speedMultiplier: 0.8,
    },
    {
      name: "Rotbloom Frenzy",
      hpFraction: 0.6,
      damageMultiplier: 1.3,
      speedMultiplier: 1.0,
    },
    {
      name: "Hollow Wrath",
      hpFraction: 0.25,
      damageMultiplier: 1.7,
      speedMultiplier: 1.3,
    },
  ],
} as const;
