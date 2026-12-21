// ---------------------------------------------------------------
// PROPOSAL data only – not wired into the game engine.
// Awaiting main-lane approval.  Do NOT treat as canon.
// ---------------------------------------------------------------

export interface CairnclaspItem {
  id: string;
  name: string;
  tier: number;
  slot: string;
  statBonus: number;
  proposal: true;
}

export const CAIRNCLASP_ITEMS: CairnclaspItem[] = [
  {
    id: "cairnclasp_ashen_gorget",
    name: "Ashen Gorget of the Hollow King",
    tier: 6,
    slot: "neck",
    statBonus: 14,
    proposal: true,
  },
  {
    id: "cairnclasp_ironveil_gauntlets",
    name: "Ironveil Gauntlets of the Barrow Watch",
    tier: 9,
    slot: "hands",
    statBonus: 22,
    proposal: true,
  },
  {
    id: "cairnclasp_dreadstone_cuirass",
    name: "Dreadstone Cuirass of the Wight Marshal",
    tier: 12,
    slot: "chest",
    statBonus: 38,
    proposal: true,
  },
  {
    id: "cairnclasp_gravebound_greaves",
    name: "Gravebound Greaves of the Pale Siege",
    tier: 4,
    slot: "legs",
    statBonus: 10,
    proposal: true,
  },
  {
    id: "cairnclasp_blightcrown_circlet",
    name: "Blightcrown Circlet of the Sunken Court",
    tier: 15,
    slot: "head",
    statBonus: 45,
    proposal: true,
  },
];
