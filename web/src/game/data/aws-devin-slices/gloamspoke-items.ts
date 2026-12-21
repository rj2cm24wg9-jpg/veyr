// ⚠ PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval. Do not claim canon.

export interface GloamspokeItem {
  id: string;
  name: string;
  tier: number;
  slot: string;
  statBonus: number;
  proposal: true;
}

export const GLOAMSPOKE_ITEMS: GloamspokeItem[] = [
  {
    id: "gloamspoke_ashen_cowl",
    name: "Ashen Cowl of the Hollow Vigil",
    tier: 5,
    slot: "head",
    statBonus: 12,
    proposal: true,
  },
  {
    id: "gloamspoke_warden_hauberk",
    name: "Warden's Dusk-Iron Hauberk",
    tier: 9,
    slot: "chest",
    statBonus: 28,
    proposal: true,
  },
  {
    id: "gloamspoke_pyre_gauntlets",
    name: "Pyre-Touched Gauntlets of Ruin",
    tier: 12,
    slot: "hands",
    statBonus: 35,
    proposal: true,
  },
  {
    id: "gloamspoke_dirge_greaves",
    name: "Dirge-Sung Greaves",
    tier: 7,
    slot: "legs",
    statBonus: 18,
    proposal: true,
  },
  {
    id: "gloamspoke_knell_amulet",
    name: "Knell of the Barrow Saint",
    tier: 3,
    slot: "neck",
    statBonus: 8,
    proposal: true,
  },
];
