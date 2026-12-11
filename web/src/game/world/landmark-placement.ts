export type LandmarkPlacement = { region: "hearthfen" | "citadel" | "hunt" | "keep" | "waste" | "mire"; kind: "standing-stones" | "ruined-tower" | "roadside-shrine" | "bell-posts" | "waystones" | "grave-king-arena"; seed: number; x: number; z: number; rot: number; scale: number };

/** Batch 7 handoff data. Coordinates are deterministic. Wired placements are built per region by buildPlacedLandmarks (landmark-kit.ts); skipped rows are listed in LANDMARK_SKIP, and grave-king-arena rows never wire. */
export const LANDMARK_PLACEMENTS: readonly LandmarkPlacement[] = [
  { region: "hearthfen", kind: "standing-stones", seed: 701, x: -34, z: 28, rot: 0.2, scale: 1.1 },
  { region: "hearthfen", kind: "roadside-shrine", seed: 702, x: 26, z: -20, rot: -0.4, scale: 1 },
  { region: "citadel", kind: "ruined-tower", seed: 703, x: -18, z: 64, rot: 0.7, scale: 1.2 },
  { region: "citadel", kind: "bell-posts", seed: 704, x: 8, z: 52, rot: 0, scale: 1 },
  { region: "hunt", kind: "waystones", seed: 705, x: 42, z: -38, rot: 1.2, scale: 1 },
  { region: "keep", kind: "standing-stones", seed: 706, x: -46, z: 18, rot: -0.3, scale: 0.9 },
  { region: "waste", kind: "roadside-shrine", seed: 707, x: 61, z: 34, rot: 2.1, scale: 1.2 },
  { region: "mire", kind: "waystones", seed: 708, x: -28, z: -57, rot: -1.1, scale: 0.85 },
  { region: "citadel", kind: "grave-king-arena", seed: 709, x: 0, z: 112, rot: 0, scale: 1 },
];

/**
 * Placements that must NOT be wired, by seed, with the reason. Checked by
 * landmark-wire.test.ts. Never invent a new position for a skipped row and
 * never move existing geometry to make room for one.
 */
export const LANDMARK_SKIP: Record<number, string> = {
  // citadel nave is |x| < 14 for z 30..94 (zones/citadel.ts); the tower would
  // stand in the dead strip between the wall (x -14.6) and the floor edge,
  // invisible from inside.
  703: "outside the citadel nave walls (|x| 18 > 14) — would sit invisible in the dead strip",
  // the Black Keep's bounds are minX -44 and its widest floor ends at x -34
  // (zones/keep.ts); the stones would float in the void outside the keep.
  706: "outside the Black Keep (local x -46 beyond bounds minX -44 and the widest floor)",
  // the waste river channel runs through (61, 34): ground there is ~3.2 m
  // below the surrounding plain (zones/waste.ts heightLocal) — the shrine
  // would sit hidden at the bottom of the channel.
  707: "sits in the waste river channel, ~3.2 m below the surrounding plain",
  // the Grave King arena is already built inline in zones/citadel.ts
  // (ARENA 0,112 r 19, braziers, Throne of Femurs); the kit would double it.
  709: "grave-king-arena already built inline in zones/citadel.ts — the kit would duplicate it",
};

/** The placements that are safe to wire. `grave-king-arena` rows never wire. */
export function wiredLandmarkPlacements(): LandmarkPlacement[] {
  return LANDMARK_PLACEMENTS.filter((p) => p.kind !== "grave-king-arena" && !(p.seed in LANDMARK_SKIP));
}

export const INTERIOR_PLACEMENTS = [
  { region: "citadel" as const, kind: "castle-interior" as const, seed: 731, x: 0, z: 0, rot: 0 },
  { region: "keep" as const, kind: "dungeon-interior" as const, seed: 732, x: 0, z: 0, rot: 0 },
] as const;
