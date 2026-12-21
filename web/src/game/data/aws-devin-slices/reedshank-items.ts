/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval. Do not claim canon.
 *
 * Reedshank elite drop table: rare items from the
 * Reedshank marshland encounters.
 */

export const REEDSHANK_ITEMS = [
  {
    id: "reedshank_bogmire_helm",
    name: "Bogmire Visage",
    tier: 6,
    slot: "head",
    statBonus: 14,
    proposal: true as const,
  },
  {
    id: "reedshank_fenrot_cuirass",
    name: "Fenrot Cuirass",
    tier: 8,
    slot: "chest",
    statBonus: 22,
    proposal: true as const,
  },
  {
    id: "reedshank_marrow_gauntlets",
    name: "Marrow-Laced Gauntlets",
    tier: 5,
    slot: "hands",
    statBonus: 10,
    proposal: true as const,
  },
  {
    id: "reedshank_blightwater_greaves",
    name: "Blightwater Greaves",
    tier: 9,
    slot: "legs",
    statBonus: 18,
    proposal: true as const,
  },
  {
    id: "reedshank_hollow_sigil",
    name: "Hollow Sigil of the Fen",
    tier: 7,
    slot: "trinket",
    statBonus: 12,
    proposal: true as const,
  },
] as const;
