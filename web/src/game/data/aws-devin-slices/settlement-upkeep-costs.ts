/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval; do not claim canon.
 */

export interface SettlementUpkeepCost {
  readonly id: string;
  readonly materialId: string;
  readonly qtyPerDay: number;
  readonly proposal: true;
}

export const SETTLEMENT_UPKEEP_COSTS: readonly SettlementUpkeepCost[] = [
  {
    id: "upkeep_firewood",
    materialId: "firewood",
    qtyPerDay: 12,
    proposal: true,
  },
  {
    id: "upkeep_tallow_candles",
    materialId: "tallow_candles",
    qtyPerDay: 4,
    proposal: true,
  },
  {
    id: "upkeep_salted_meat",
    materialId: "salted_meat",
    qtyPerDay: 6,
    proposal: true,
  },
  {
    id: "upkeep_iron_nails",
    materialId: "iron_nails",
    qtyPerDay: 3,
    proposal: true,
  },
] as const;
