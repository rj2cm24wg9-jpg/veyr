/**
 * Sights worth a page in the cave journal. A sight is known from the cave's own survey, which is
 * already saved with the character: each has a mark that comes within survey reach exactly where
 * the sight comes into view, so first sight, the place title and the journal page always agree
 * and nothing new is saved. Pure data and maths; world/glowcapGrotto.ts draws the grotto.
 */
import { caveLayout, CAVE_BY_ID, type CaveId } from "./caves.ts";
import { decodeSurvey, pointRevealed, SURVEY_SIZE } from "./discovery.ts";
import { ZONES } from "./zones.ts";

export type CaveSketch = {
  id: "glowcaps" | "rimefall";
  cave: CaveId;
  title: string;
  /** what the delver wrote under the drawing */
  note: string;
  /** the room it fills (index in the cave's layout) */
  room: number;
  /** a survey cell, 26 m past the point where the room opens up in front of you */
  cell: readonly [col: number, row: number];
};

export const CAVE_SKETCHES: readonly CaveSketch[] = [
  {
    id: "glowcaps", cave: "cave_mosshollow", title: "The Glowcap Grotto", room: 1, cell: [15, 20],
    note: "Taller than I am, and warm to stand under. They crowd where the stone drips. I tried to count the drops, and lost count, and stayed a while anyway.",
  },
  {
    id: "rimefall", cave: "cave_rimefall", title: "Rimefall Grotto", room: 0, cell: [15, 8],
    note: "The ice rang when I walked under it. One note, then the whole wall took it up. My lamp has not felt warm since.",
  },
];

/** How far revealSurvey (discovery.ts) reaches. */
const REACH = 26;

/** The sketch of a cave, once its sight has been seen. */
export function sketchSeen(cave: string, survey?: string): CaveSketch | undefined {
  const s = CAVE_SKETCHES.find((v) => v.cave === cave);
  if (!s || !survey) return undefined;
  const [x, z] = cellCentre(s);
  return pointRevealed(decodeSurvey(survey), ZONES[s.cave].bounds, x, z) ? s : undefined;
}

function cellCentre(s: CaveSketch): [number, number] {
  const b = ZONES[s.cave].bounds;
  return [b.minX + (s.cell[0] + 0.5) * (b.maxX - b.minX) / SURVEY_SIZE, b.minZ + (s.cell[1] + 0.5) * (b.maxZ - b.minZ) / SURVEY_SIZE];
}

/** Whether a cave-local point is inside the sight: in its room, and past the point where it is first seen. */
export function inSight(s: CaveSketch, x: number, z: number): boolean {
  const [cx, cz] = cellCentre(s);
  return caveLayout(CAVE_BY_ID[s.cave]).roomAt(x, z).i === s.room && Math.hypot(x - cx, z - cz) <= REACH;
}

// ------------------------------------------------------------------ the Glowcap Grotto, cave-local metres

/** Glowcaps by height. The two tall ones either side of the way on frame the view from the way in. */
export const GLOWCAPS: readonly { x: number; z: number; h: number }[] = [
  { x: -7.7, z: 24.2, h: 2.3 }, { x: -3.0, z: 24.1, h: 1.9 },
  { x: -9.3, z: 23.0, h: 1.5 }, { x: -9.4, z: 19.6, h: 2.0 }, { x: -8.5, z: 18.0, h: 1.2 },
  { x: -1.4, z: 22.9, h: 1.3 }, { x: -2.6, z: 18.4, h: 1.0 },
];

/** Little ones: round the tall caps, and up the tunnel from the mouth so the light leads you in. */
export const CAPLETS: readonly { x: number; z: number; s: number }[] = [
  { x: -1.6, z: 11.4, s: 0.75 }, { x: -5.0, z: 12.1, s: 0.9 }, { x: -3.1, z: 15.4, s: 1.0 }, { x: -6.5, z: 15.8, s: 1.1 },
  { x: -8.6, z: 24.4, s: 1.2 }, { x: -7.0, z: 24.7, s: 0.8 }, { x: -3.6, z: 24.8, s: 0.9 }, { x: -2.2, z: 24.1, s: 1.2 },
  { x: -9.9, z: 20.6, s: 1.1 }, { x: -9.0, z: 18.8, s: 0.9 }, { x: -1.2, z: 22.1, s: 0.9 }, { x: -9.8, z: 22.2, s: 0.8 },
];

/** Pools under the dripstone: where the drops land, how wide the water is, and the time between drops. */
export const DRIPS: readonly { x: number; z: number; r: number; every: number; phase: number }[] = [
  { x: -7.9, z: 21.4, r: 1.45, every: 2.6, phase: 0 },
  { x: -7.2, z: 20.8, r: 0, every: 3.7, phase: 1.3 },
  { x: -3.1, z: 22.4, r: 0.95, every: 3.1, phase: 0.7 },
];

// ------------------------------------------------------------------ the ice at the mouth of Rimefall, cave-local metres

/** The line the icicles hang on, just short of where the cave's name is learned: you walk under them to learn it. */
export const RIME_CURTAIN = { z: 6.1, half: 5.4, gap: 1.5 } as const;
/** How far above the floor the ice ends, `x` metres off the middle: head height and more where you walk, nearly to the floor at the sides. */
export const curtainTip = (x: number) => {
  const t = Math.max(0, Math.abs(x) - RIME_CURTAIN.gap) / (RIME_CURTAIN.half - RIME_CURTAIN.gap);
  return 3.5 - 3.1 * Math.min(1, t) ** 0.8;
};
/** Frozen falls standing floor to roof either side. */
export const RIME_COLUMNS: readonly { x: number; z: number; s: number }[] = [{ x: -3.6, z: 6.3, s: 0.8 }, { x: 4.3, z: 6.0, s: 0.75 }];
