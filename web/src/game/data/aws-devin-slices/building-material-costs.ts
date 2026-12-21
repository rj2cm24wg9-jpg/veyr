/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval before integration.
 * Do not treat these values as canon.
 */

export interface BuildingMaterialCost {
  /** Identifier in the form build_<building>_<material> */
  id: string;
  /** Reference to a material kind */
  materialId: string;
  /** Positive-integer quantity needed per structural piece */
  qtyPerPiece: number;
  /** Always true while this file remains a proposal */
  proposal: true;
}

export const BUILDING_MATERIAL_COSTS: BuildingMaterialCost[] = [
  // B01 – Serfs' Hovel
  { id: "build_hovel_roughstone",   materialId: "roughstone",   qtyPerPiece: 6,  proposal: true },
  { id: "build_hovel_wattle",       materialId: "wattle",       qtyPerPiece: 4,  proposal: true },

  // B02 – Blacksmith Forge
  { id: "build_forge_darkite_ingot", materialId: "darkite_ingot", qtyPerPiece: 3, proposal: true },
  { id: "build_forge_charcoite",     materialId: "charcoite",     qtyPerPiece: 8, proposal: true },

  // B03 – Watchtower
  { id: "build_watchtower_ashwood",  materialId: "ashwood",  qtyPerPiece: 10, proposal: true },
  { id: "build_watchtower_ironband", materialId: "ironband", qtyPerPiece: 5,  proposal: true },
];
