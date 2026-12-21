/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval; do not claim canon.
 */

export interface BridgeBuildingCost {
  id: string;
  materialId: string;
  qtyPerSpan: number;
  maxSpan: number;
  proposal: true;
}

export const BRIDGE_BUILDING_COSTS: BridgeBuildingCost[] = [
  {
    id: "bridge_rotting_oak",
    materialId: "rotting_oak_plank",
    qtyPerSpan: 12,
    maxSpan: 8,
    proposal: true,
  },
  {
    id: "bridge_blackstone",
    materialId: "blackstone_block",
    qtyPerSpan: 20,
    maxSpan: 14,
    proposal: true,
  },
  {
    id: "bridge_wrought_iron",
    materialId: "wrought_iron_beam",
    qtyPerSpan: 6,
    maxSpan: 18,
    proposal: true,
  },
  {
    id: "bridge_bonewood",
    materialId: "bonewood_timber",
    qtyPerSpan: 10,
    maxSpan: 10,
    proposal: true,
  },
];
