/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval before integration.
 * Do not treat these values as canon.
 */

export interface CaveLayerMaterial {
  depth: number;
  name: string;
  hardness: number;
  proposal: true;
}

export const CAVE_LAYER_MATERIALS: CaveLayerMaterial[] = [
  { depth: 1, name: "Rotting Loam",       hardness: 1,  proposal: true },
  { depth: 2, name: "Bonemarrow Clay",    hardness: 3,  proposal: true },
  { depth: 3, name: "Blighted Shale",     hardness: 6,  proposal: true },
  { depth: 4, name: "Dreadstone",         hardness: 10, proposal: true },
  { depth: 5, name: "Abyssal Ironite",    hardness: 15, proposal: true },
];
