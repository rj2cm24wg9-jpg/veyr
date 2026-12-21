/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval; do not claim canon.
 */

export interface SteedFeed {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly staminaRestore: number;
  readonly costQty: number;
  readonly proposal: true;
}

export const STEED_FEED_TABLE: readonly SteedFeed[] = [
  {
    id: "feed_blackmoor_oats",
    name: "Blackmoor Oats",
    description: "Hardy grain harvested from the fog-drenched moors.",
    staminaRestore: 10,
    costQty: 3,
    proposal: true,
  },
  {
    id: "feed_gravehollow_hay",
    name: "Gravehollow Hay",
    description: "Sun-dried bales cut from the fields beyond the barrow.",
    staminaRestore: 20,
    costQty: 5,
    proposal: true,
  },
  {
    id: "feed_wormwood_mash",
    name: "Wormwood Mash",
    description: "A bitter pulp that renews even the most haggard destrier.",
    staminaRestore: 35,
    costQty: 9,
    proposal: true,
  },
  {
    id: "feed_ashen_root_blend",
    name: "Ashen Root Blend",
    description: "Charred roots ground with bone-meal, prized by dark riders.",
    staminaRestore: 50,
    costQty: 14,
    proposal: true,
  },
] as const;
