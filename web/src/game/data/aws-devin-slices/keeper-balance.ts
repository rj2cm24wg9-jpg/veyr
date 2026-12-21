/**
 * PROPOSAL — Keeper (boss) balance data.
 * This is speculative design data only, NOT wired into the game.
 * Awaiting main-lane approval before any integration.
 * Do not treat these numbers as canon.
 */

export const KEEPER_BALANCE = {
  id: "keeper" as const,
  proposal: true as const,

  /** Solo hit-points — higher than a normal elite. */
  soloHp: 18_000,
  /** Extra HP added per additional player in co-op. */
  coopHpPerExtraPlayer: 6_000,

  /**
   * Boss phases, ordered by descending hpFraction.
   * hpFraction: the HP threshold (1 = full) at which the phase begins.
   * damageMultiplier: 1–2×  base damage scalar.
   * speedMultiplier: 0.5–1.5× base movement scalar.
   */
  phases: [
    {
      name: "The Warden Stirs",
      hpFraction: 1,
      damageMultiplier: 1,
      speedMultiplier: 0.8,
    },
    {
      name: "Ashen Fury",
      hpFraction: 0.55,
      damageMultiplier: 1.4,
      speedMultiplier: 1.1,
    },
    {
      name: "Dread Collapse",
      hpFraction: 0.2,
      damageMultiplier: 1.8,
      speedMultiplier: 1.4,
    },
  ],
} as const;
