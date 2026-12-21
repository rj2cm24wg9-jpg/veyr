// ============================================================
// PROPOSAL data only — not wired into the game engine.
// Awaiting main-lane approval before integration.
// Do not treat these values as canon; they exist solely to
// sketch the W10 placement-limit design for review.
// ============================================================

/**
 * Governs how aggressively a vassal may reshape the land
 * within a single decree (action). Inspired by the edicts
 * of the Stonewright Conclave beneath the Iron Marches.
 */
export const W10_PLACEMENT_LIMITS = {
  /** Marks this record as an unapproved proposal. */
  proposal: true as const,

  /** Maximum earth a vassal may lay per decree (cubic stones). */
  maxFillPerAction: 64,

  /** Greatest vertical shift permitted between adjacent plots (stones). */
  maxHeightDelta: 4,

  /** Hallowed radius around a keep that forbids rival placement (stones). */
  protectedRadius: 12,

  /** Seconds a vassal must wait between successive decrees. */
  cooldownSeconds: 5,
};
