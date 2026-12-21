// PROPOSAL data only — not wired in.

export interface WatchtowerUpgradeCost {
  id: string;
  tier: number;
  materialQty: number;
  defenceBonus: number;
  proposal: true;
}

export const WATCHTOWER_UPGRADE_COSTS: WatchtowerUpgradeCost[] = [
  { id: "tower_wood",    tier: 1, materialQty:  50, defenceBonus:  5, proposal: true },
  { id: "tower_stone",   tier: 2, materialQty: 150, defenceBonus: 15, proposal: true },
  { id: "tower_iron",    tier: 3, materialQty: 400, defenceBonus: 30, proposal: true },
  { id: "tower_crystal", tier: 4, materialQty: 900, defenceBonus: 50, proposal: true },
];
