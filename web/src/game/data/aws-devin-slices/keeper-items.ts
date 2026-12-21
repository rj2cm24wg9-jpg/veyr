/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval; do not claim canon.
 *
 * Keeper (boss) item drops: dark-medieval themed equipment.
 */

export interface KeeperItem {
  id: string;
  name: string;
  tier: number;
  slot: string;
  statBonus: number;
  proposal: true;
}

export const KEEPER_ITEMS: KeeperItem[] = [
  {
    id: "keeper_ashen_crown",
    name: "Ashen Crown of the Fallen Keeper",
    tier: 12,
    slot: "head",
    statBonus: 18,
    proposal: true,
  },
  {
    id: "keeper_blighted_cuirass",
    name: "Blighted Cuirass of Eternal Dusk",
    tier: 10,
    slot: "chest",
    statBonus: 24,
    proposal: true,
  },
  {
    id: "keeper_hollowed_greatsword",
    name: "Hollowed Greatsword of the Crypt Warden",
    tier: 14,
    slot: "mainhand",
    statBonus: 30,
    proposal: true,
  },
  {
    id: "keeper_dreadbone_gauntlets",
    name: "Dreadbone Gauntlets of the Pale Watch",
    tier: 8,
    slot: "hands",
    statBonus: 12,
    proposal: true,
  },
];
