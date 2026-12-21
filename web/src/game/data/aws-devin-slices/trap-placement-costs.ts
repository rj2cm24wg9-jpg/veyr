/**
 * PROPOSAL DATA ONLY — not wired into the game.
 * Awaiting main-lane approval before integration.
 * Do not treat these values as canon; they exist solely for
 * design review of settlement-defence trap placement costs.
 */

export interface TrapPlacementCost {
  id: string;
  materialId: string;
  qty: number;
  damage: number;
  proposal: true;
}

export const TRAP_PLACEMENT_COSTS: TrapPlacementCost[] = [
  {
    id: "trap_iron_jaws",
    materialId: "wrought_iron",
    qty: 4,
    damage: 35,
    proposal: true,
  },
  {
    id: "trap_spiked_pit",
    materialId: "sharpened_stakes",
    qty: 12,
    damage: 50,
    proposal: true,
  },
  {
    id: "trap_tar_snare",
    materialId: "boiled_pitch",
    qty: 6,
    damage: 20,
    proposal: true,
  },
  {
    id: "trap_gallows_wire",
    materialId: "blackened_wire",
    qty: 8,
    damage: 40,
    proposal: true,
  },
];
