/**
 * PROPOSAL data only — not wired into the game, awaiting main-lane approval.
 * Do not treat as canon. Subject to change or removal at any time.
 */

export interface FishingBait {
  readonly id: string;
  readonly name: string;
  readonly attractBonus: number;
  readonly tier: number;
  readonly proposal: true;
}

export const FISHING_BAIT_TABLE: readonly FishingBait[] = [
  {
    id: "bait_grave_worm",
    name: "Grave Worm",
    attractBonus: 0.05,
    tier: 1,
    proposal: true,
  },
  {
    id: "bait_blighted_leech",
    name: "Blighted Leech",
    attractBonus: 0.12,
    tier: 3,
    proposal: true,
  },
  {
    id: "bait_carrion_grub",
    name: "Carrion Grub",
    attractBonus: 0.25,
    tier: 6,
    proposal: true,
  },
  {
    id: "bait_ashen_minnow",
    name: "Ashen Minnow",
    attractBonus: 0.40,
    tier: 9,
    proposal: true,
  },
  {
    id: "bait_dreadmarsh_eel",
    name: "Dreadmarsh Eel",
    attractBonus: 0.60,
    tier: 12,
    proposal: true,
  },
  {
    id: "bait_soulrot_larva",
    name: "Soulrot Larva",
    attractBonus: 0.80,
    tier: 15,
    proposal: true,
  },
] as const;
