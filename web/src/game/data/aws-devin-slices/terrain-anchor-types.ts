// ============================================================
// PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval; do not claim canon.
// ============================================================

export interface ProtectedAnchorType {
  readonly id: string;
  readonly radius: number;
  readonly blocksExcavation: boolean;
  readonly proposal: true;
}

export const PROTECTED_ANCHOR_TYPES: readonly ProtectedAnchorType[] = [
  {
    id: "anchor_crypt_seal",
    radius: 12,
    blocksExcavation: true,
    proposal: true,
  },
  {
    id: "anchor_gallows_mound",
    radius: 8,
    blocksExcavation: false,
    proposal: true,
  },
  {
    id: "anchor_iron_reliquary",
    radius: 15,
    blocksExcavation: true,
    proposal: true,
  },
  {
    id: "anchor_ashen_barrow",
    radius: 10,
    blocksExcavation: false,
    proposal: true,
  },
] as const;
