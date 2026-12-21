/**
 * PROPOSAL — Cairnclasp elite balance data.
 * This is speculative design data only, NOT wired into the game.
 * Awaiting main-lane approval before any integration.
 * Do not treat these values as canon.
 */

export const CAIRNCLASP_BALANCE = {
  id: "cairnclasp" as const,
  proposal: true as const,

  /** Base HP when fighting solo. */
  soloHp: 4200,
  /** Extra HP added per additional player in co-op. */
  coopHpPerExtraPlayer: 1400,

  phases: [
    {
      name: "Warden of the Barrow",
      hpFraction: 1,
      damageMultiplier: 1,
      speedMultiplier: 0.8,
    },
    {
      name: "Shattered Vigil",
      hpFraction: 0.55,
      damageMultiplier: 1.4,
      speedMultiplier: 1.0,
    },
    {
      name: "Graveborn Fury",
      hpFraction: 0.2,
      damageMultiplier: 1.8,
      speedMultiplier: 1.3,
    },
  ],
} as const;
