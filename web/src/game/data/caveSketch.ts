/**
 * Sights worth a page in the cave journal. A sight is known from the cave's own survey, which is
 * already saved with the character: each has a mark that comes within survey reach exactly where
 * the sight comes into view, so first sight, the place title and the journal page always agree
 * and nothing new is saved. Pure data and maths; world/glowcapGrotto.ts draws the grotto.
 */
import { distToPolyline } from "../engine/noise.ts";
import { caveLayout, caveSeams, caveWays, CAVE_BY_ID, ORE_ROCK, type CaveId } from "./caves.ts";
import { decodeSurvey, pointRevealed, SURVEY_SIZE } from "./discovery.ts";
import { ZONES } from "./zones.ts";

export type CaveSketch = {
  id: "glowcaps" | "rimefall" | "stilledfall";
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
  {
    id: "stilledfall", cave: "cave_rimefall", title: "The Stilled Fall", room: 4, cell: [13, 24],
    note: "I found where my lamp's warmth went. It ran ahead of me through the frost, bloom to bloom, down to a river that stopped halfway and never finished falling.",
  },
];

/** How far revealSurvey (discovery.ts) reaches. */
const REACH = 26;

/** The sketches of a cave whose sights have been seen, from the mouth inward. */
export function sketchesSeen(cave: string, survey?: string): CaveSketch[] {
  const all = survey ? CAVE_SKETCHES.filter((v) => v.cave === cave) : [];
  if (!all.length) return all;
  const seen = decodeSurvey(survey);
  return all.filter((s) => pointRevealed(seen, ZONES[s.cave].bounds, ...cellCentre(s)));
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

// ------------------------------------------------------------------ the frost that leads down to the Stilled Fall, cave-local metres

/** The way down from under the ice to the edge of the Black Pool. */
export const RIME_WAY: readonly (readonly [number, number])[] = (() => {
  const L = caveLayout(CAVE_BY_ID.cave_rimefall), ways = caveWays(CAVE_BY_ID.cave_rimefall), room = CAVE_SKETCHES.find((s) => s.id === "stilledfall")!.room;
  const out: [number, number][] = [[0, RIME_CURTAIN.z]];
  for (let i = 0; i < room; i++) {
    const [a, b] = [L.rooms[i], L.rooms[i + 1]];
    out.push(...ways.find((w) => w[0][0] === a.x && w[0][1] === a.z && w[w.length - 1][0] === b.x && w[w.length - 1][1] === b.z)!.slice(1));
  }
  // short of the water
  const end = out.pop()!, from = out[out.length - 1], far = Math.hypot(end[0] - from[0], end[1] - from[1]);
  let s = far;
  while (s > 0 && L.water(from[0] + (end[0] - from[0]) * s / far, from[1] + (end[1] - from[1]) * s / far) > 0) s -= 0.1;
  out.push([from[0] + (end[0] - from[0]) * s / far, from[1] + (end[1] - from[1]) * s / far]);
  return out;
})();
const legs = RIME_WAY.slice(1).map(([x, z], i) => { const [a, b] = RIME_WAY[i]; return { a, b, dx: x - a, dz: z - b, len: Math.hypot(x - a, z - b) }; });
export const RIME_WAY_LENGTH = legs.reduce((n, l) => n + l.len, 0);

/** How far along the way down a point is, or -1 where it is off it, in a side passage. */
export function rimeWayAt(x: number, z: number): number {
  let best = 7, at = -1, run = 0;
  for (const l of legs) {
    const k = Math.max(0, Math.min(1, ((x - l.a) * l.dx + (z - l.b) * l.dz) / (l.len * l.len))), d = Math.hypot(x - l.a - l.dx * k, z - l.b - l.dz * k);
    if (d < best) { best = d; at = run + k * l.len; }
    run += l.len;
  }
  return at;
}

/** Frost blooms either side of the way, clear of its middle, of the ore and of the water; `at` is how far down each one is. */
export const RIME_BLOOMS: readonly { x: number; z: number; at: number }[] = (() => {
  const def = CAVE_BY_ID.cave_rimefall, L = caveLayout(def), seams = caveSeams(def), out: { x: number; z: number; at: number }[] = [];
  const fits = (x: number, z: number) => L.inside(x, z) && !L.water(x, z) && [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([a, b]) => L.inside(x + a, z + b))
    && seams.every((s) => Math.hypot(s.x - x, s.z - z) > ORE_ROCK + 0.45) && distToPolyline(x, z, RIME_WAY as [number, number][]) > 1;
  let side = 1;
  for (let at = 3.5; at < RIME_WAY_LENGTH; at += 2.1) {
    let s = at, k = 0;
    while (s > legs[k].len) s -= legs[k++].len;
    const l = legs[k], x = l.a + l.dx * s / l.len, z = l.b + l.dz * s / l.len;
    for (const [e, off] of [[side, 1.3], [side, 1.1], [-side, 1.3], [-side, 1.1]]) {
      const bx = x - l.dz / l.len * off * e, bz = z + l.dx / l.len * off * e;
      if (!fits(bx, bz)) continue;
      out.push({ x: bx, z: bz, at });
      side = -e;
      break;
    }
  }
  return out;
})();

/** The fall itself: where its middle stands in the pool, the way it faces, and half its width. */
export const STILLED_FALL = { x: 2.7, z: 82.9, yaw: Math.atan2(0.6 - 2.7, 79 - 82.9), half: 2 } as const;
