// PROPOSAL data only — not wired in.

export interface RopeLadderCost {
  id: string;
  qtyPerMetre: number;
  maxDepthMetres: number;
  proposal: true;
}

export const ROPE_LADDER_COSTS: RopeLadderCost[] = [
  { id: "ladder_rope_light",   qtyPerMetre: 2,  maxDepthMetres: 10,  proposal: true },
  { id: "ladder_rope_medium",  qtyPerMetre: 3,  maxDepthMetres: 25,  proposal: true },
  { id: "ladder_rope_heavy",   qtyPerMetre: 5,  maxDepthMetres: 50,  proposal: true },
  { id: "ladder_rope_extreme", qtyPerMetre: 8,  maxDepthMetres: 100, proposal: true },
];
