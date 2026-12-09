export type LandmarkPlacement = { region: "hearthfen" | "citadel" | "hunt" | "keep" | "waste" | "mire"; kind: "standing-stones" | "ruined-tower" | "roadside-shrine" | "bell-posts" | "waystones" | "grave-king-arena"; seed: number; x: number; z: number; rot: number; scale: number };

/** Batch 7 handoff data. Coordinates are deterministic and intentionally not wired into zones. */
export const LANDMARK_PLACEMENTS: readonly LandmarkPlacement[] = [
  { region: "hearthfen", kind: "standing-stones", seed: 701, x: -34, z: 28, rot: 0.2, scale: 1.1 },
  { region: "hearthfen", kind: "roadside-shrine", seed: 702, x: 26, z: -20, rot: -0.4, scale: 1 },
  { region: "citadel", kind: "ruined-tower", seed: 703, x: -18, z: 64, rot: 0.7, scale: 1.2 },
  { region: "citadel", kind: "bell-posts", seed: 704, x: 8, z: 52, rot: 0, scale: 1 },
  { region: "hunt", kind: "waystones", seed: 705, x: 42, z: -38, rot: 1.2, scale: 1 },
  { region: "keep", kind: "standing-stones", seed: 706, x: -46, z: 18, rot: -0.3, scale: 0.9 },
  { region: "waste", kind: "roadside-shrine", seed: 707, x: 61, z: 34, rot: 2.1, scale: 1.2 },
  { region: "mire", kind: "waystones", seed: 708, x: -28, z: -57, rot: -1.1, scale: 0.85 },
  { region: "keep", kind: "grave-king-arena", seed: 709, x: 0, z: 112, rot: 0, scale: 1 },
];

export const INTERIOR_PLACEMENTS = [
  { region: "citadel" as const, kind: "castle-interior" as const, seed: 731, x: 0, z: 0, rot: 0 },
  { region: "keep" as const, kind: "dungeon-interior" as const, seed: 732, x: 0, z: 0, rot: 0 },
] as const;
