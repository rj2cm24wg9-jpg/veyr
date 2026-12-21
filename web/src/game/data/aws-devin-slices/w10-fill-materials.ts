// ---------------------------------------------------------------
// PROPOSAL data only – not wired into the game engine.
// Awaiting main-lane approval before any integration.
// Do NOT treat these entries as canon.
// ---------------------------------------------------------------

export const W10_FILL_MATERIALS = [
  { id: "fill_loose_ash",       name: "Loose Ash",        hardness: 1,  stackLimit: 64, digSeconds: 0.4,  proposal: true as const },
  { id: "fill_grave_soil",      name: "Grave Soil",       hardness: 2,  stackLimit: 64, digSeconds: 0.8,  proposal: true as const },
  { id: "fill_crypt_clay",      name: "Crypt Clay",       hardness: 4,  stackLimit: 32, digSeconds: 1.5,  proposal: true as const },
  { id: "fill_charred_rubble",  name: "Charred Rubble",   hardness: 6,  stackLimit: 32, digSeconds: 2.2,  proposal: true as const },
  { id: "fill_blighted_gravel", name: "Blighted Gravel",  hardness: 8,  stackLimit: 16, digSeconds: 3.0,  proposal: true as const },
  { id: "fill_ironslag_pack",   name: "Ironslag Pack",    hardness: 12, stackLimit: 16, digSeconds: 4.5,  proposal: true as const },
] as const;
