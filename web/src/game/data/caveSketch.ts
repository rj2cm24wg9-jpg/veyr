/**
 * Sights worth a page in the cave journal. A sight is known from the cave's own survey, which is
 * already saved with the character: each has a mark that comes within survey reach exactly where
 * the sight comes into view, so first sight, the place title and the journal page always agree
 * and nothing new is saved. A sight that hides a cache is drawn once the cache is opened, which is saved too.
 * Pure data and maths; world/glowcapGrotto.ts draws the grotto.
 */
import { distToPolyline } from "../engine/noise.ts";
import { caveLayout, caveSeams, caveWays, CAVE_BY_ID, ORE_ROCK, type CaveId } from "./caves.ts";
import { decodeSurvey, pointRevealed, SURVEY_SIZE } from "./discovery.ts";
import { ZONES } from "./zones.ts";

export type CaveSketch = {
  id: "glowcaps" | "rimefall" | "stilledfall" | "warmhollow" | "farlanding" | "lastshare";
  cave: CaveId;
  title: string;
  /** what the delver wrote under the drawing */
  note: string;
  /** the room it fills (index in the cave's layout) */
  room: number;
  /** a survey cell, 26 m past the point where the room opens up in front of you */
  cell?: readonly [col: number, row: number];
  /** or the cache that has to be opened there (data/explore.ts FINDS) */
  find?: string;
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
  {
    id: "warmhollow", cave: "cave_rimefall", title: "The Warm Hollow", room: 9, find: "c_cave_rimefall_secret",
    note: "Every lamp that ever went cold in Rimefall went cold for this. They have grown fat on it. I took what the last delver left, and the light walked me home.",
  },
  {
    id: "farlanding", cave: "cave_smugglers", title: "The Far Landing", room: 4, cell: [11, 24],
    note: "The cable comes in from the Lanternvein lift, two hundred paces east, and it is still hauling. Eighteen strokes on the board, and one more scratched underneath. When it knocked, I stood clear of the ring.",
  },
  {
    id: "lastshare", cave: "cave_smugglers", title: "The Nineteenth Share", room: 0, find: "c_cave_smugglers_share",
    note: "The small lamp caught as I came up, and the wage box under it let go of its lid. Eighteen shares drawn. The nineteenth was silver and a lamp-helm, the strap taken in as far as it would go. I let it out again. Nobody to ask whose it was.",
  },
];

/** How far revealSurvey (discovery.ts) reaches. */
const REACH = 26;

/** The sketches of a cave whose sights have been seen, from the mouth inward. */
export function sketchesSeen(cave: string, survey?: string, finds: readonly string[] = []): CaveSketch[] {
  const all = CAVE_SKETCHES.filter((v) => v.cave === cave);
  if (!all.length) return all;
  const seen = decodeSurvey(survey);
  return all.filter((s) => s.cell ? pointRevealed(seen, ZONES[s.cave].bounds, ...cellCentre(s)) : finds.includes(s.find!));
}

function cellCentre(s: CaveSketch): [number, number] {
  const b = ZONES[s.cave].bounds;
  return [b.minX + (s.cell![0] + 0.5) * (b.maxX - b.minX) / SURVEY_SIZE, b.minZ + (s.cell![1] + 0.5) * (b.maxZ - b.minZ) / SURVEY_SIZE];
}

/** Whether a cave-local point is inside the sight: in its room, and past the point where it is first seen. */
export function inSight(s: CaveSketch, x: number, z: number): boolean {
  const room = caveLayout(CAVE_BY_ID[s.cave]).rooms[s.room];
  if (!s.cell) return Math.hypot(x - room.x, z - room.z) < room.r + 0.6;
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
const legsOf = (way: readonly (readonly [number, number])[]) => way.slice(1).map(([x, z], i) => { const [a, b] = way[i]; return { a, b, dx: x - a, dz: z - b, len: Math.hypot(x - a, z - b) }; });
type Leg = ReturnType<typeof legsOf>[number];
const legs = legsOf(RIME_WAY);
export const RIME_WAY_LENGTH = legs.reduce((n, l) => n + l.len, 0);

/** How far along the way down a point is, or -1 where it is off it, in a side passage. */
export const rimeWayAt = (x: number, z: number) => along(legs, 7, x, z);
function along(legs: readonly Leg[], off: number, x: number, z: number): number {
  let best = off, at = -1, run = 0;
  for (const l of legs) {
    const k = Math.max(0, Math.min(1, ((x - l.a) * l.dx + (z - l.b) * l.dz) / (l.len * l.len))), d = Math.hypot(x - l.a - l.dx * k, z - l.b - l.dz * k);
    if (d < best) { best = d; at = run + k * l.len; }
    run += l.len;
  }
  return at;
}

/** Frost blooms either side of the way, clear of its middle, of the ore and of the water; `at` is how far down each one is. */
export const RIME_BLOOMS = bloomsBeside(RIME_WAY, legs, 3.5, RIME_WAY_LENGTH);
function bloomsBeside(way: readonly (readonly [number, number])[], legs: readonly Leg[], start: number, stop: number): readonly { x: number; z: number; at: number }[] {
  const def = CAVE_BY_ID.cave_rimefall, L = caveLayout(def), seams = caveSeams(def), out: { x: number; z: number; at: number }[] = [];
  const fits = (x: number, z: number) => L.inside(x, z) && !L.water(x, z) && [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([a, b]) => L.inside(x + a, z + b))
    && seams.every((s) => Math.hypot(s.x - x, s.z - z) > ORE_ROCK + 0.45) && distToPolyline(x, z, way as [number, number][]) > 1;
  let side = 1;
  for (let at = start; at < stop; at += 2.1) {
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
}

/** The fall itself: where its middle stands in the pool, the way it faces, and half its width. */
export const STILLED_FALL = { x: 2.7, z: 82.9, yaw: Math.atan2(0.6 - 2.7, 79 - 82.9), half: 2 } as const;

// ------------------------------------------------------------------ the Warm Hollow, up the crawl off the shaft, cave-local metres

/** Where the light goes on from the fall: over the pool's far bank, across the shaft, and up the crawl to the hollow. */
const crawl = caveLayout(CAVE_BY_ID.cave_rimefall).tunnels.find((t) => t.crawl)!.pts;
export const HOLLOW_WAY: readonly (readonly [number, number])[] = (() => {
  const L = caveLayout(CAVE_BY_ID.cave_rimefall), down = caveWays(CAVE_BY_ID.cave_rimefall)[5], [a, b] = down;
  let k = 0;
  while (L.water(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k) > 0) k += 0.02;
  // it cuts across the shaft to the crawl, short of the middle of the room
  return [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], b, [-3.4, 93.4], crawl[0], crawl[1]];
})();
const hollowLegs = legsOf(HOLLOW_WAY);
export const HOLLOW_WAY_LENGTH = hollowLegs.reduce((n, l) => n + l.len, 0);
/** How far along the way a point is, or -1 off it. */
export const hollowWayAt = (x: number, z: number) => along(hollowLegs, 7, x, z);
/** Where the crawl begins: frost up to here, and past it what the warmth has grown. */
export const CRAWL_AT = HOLLOW_WAY_LENGTH - hollowLegs[hollowLegs.length - 1].len;
export const HOLLOW_BLOOMS = bloomsBeside(HOLLOW_WAY, hollowLegs, 1, CRAWL_AT - 1.2);

const hollow = caveLayout(CAVE_BY_ID.cave_rimefall).rooms.find((o) => o.role === "secret")!;
/** Tall glowcaps in a ring round the cache, open where the crawl comes in, and low at the back, where the camera stands when you turn to leave. `turn` is measured from the way in. */
export const HOLLOW_CAPS: readonly { x: number; z: number; h: number }[] = ([[1.0, 1.3], [1.7, 2.4], [2.45, 1.4], [3.83, 1.25], [4.55, 2.2], [5.28, 1.2]] as const).map(([turn, h]) => {
  const [a, b] = crawl[1], way = Math.atan2(b - hollow.z, a - hollow.x) + turn;
  return { x: hollow.x + Math.cos(way) * 2.3, z: hollow.z + Math.sin(way) * 2.3, h };
});
/** Little ones along the foot of the crawl's walls, thicker and larger toward the hollow, and among the tall ones. */
export const HOLLOW_CAPLETS: readonly { x: number; z: number; s: number; at: number }[] = (() => {
  const l = hollowLegs[hollowLegs.length - 1], out: { x: number; z: number; s: number; at: number }[] = [];
  for (let d = -0.4, i = 0; d < l.len; d += 1.15 - 0.05 * d, i++) {
    const e = (i % 2 ? 0.72 : -0.72), k = d / l.len;
    out.push({ x: l.a + l.dx * k - l.dz / l.len * e, z: l.b + l.dz * k + l.dx / l.len * e, s: 0.6 + 0.6 * Math.max(0, k), at: CRAWL_AT + d });
  }
  for (let i = 0; i < HOLLOW_CAPS.length - 1; i++) {
    const [a, b] = [HOLLOW_CAPS[i], HOLLOW_CAPS[i + 1]];
    out.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, s: 0.8 + (i % 3) * 0.2, at: HOLLOW_WAY_LENGTH });
  }
  return out;
})();

// ------------------------------------------------------------------ the old haulage in the Smugglers' Cut, cave-local metres

/** The pit head in the Cart Gallery where the lift cage hangs, and the way it faces: toward whoever comes in. */
export const CUT_LIFT = { x: -6.5, z: 79.4, yaw: Math.atan2(0.44, -0.9) } as const;
/** The hauling cable: in at the mouth, along the way through every room, and up over the cage. */
export const CUT_WAY: readonly (readonly [number, number])[] = (() => {
  const def = CAVE_BY_ID.cave_smugglers, L = caveLayout(def), ways = caveWays(def), out: [number, number][] = [[0, 6]];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [L.rooms[i], L.rooms[i + 1]];
    out.push(...ways.find((w) => w[0][0] === a.x && w[0][1] === a.z && w[w.length - 1][0] === b.x && w[w.length - 1][1] === b.z)!.slice(1));
  }
  out[out.length - 1] = [CUT_LIFT.x, CUT_LIFT.z];
  return out;
})();
const cutLegs = legsOf(CUT_WAY);
export const CUT_WAY_LENGTH = cutLegs.reduce((n, l) => n + l.len, 0);
/** How far along the cable a point is, or -1 off it. */
export const cutWayAt = (x: number, z: number) => along(cutLegs, 7, x, z);
/** Where the cable is, `s` metres in. */
export function cutWayPoint(s: number): [number, number] {
  let k = 0;
  while (k < cutLegs.length - 1 && s > cutLegs[k].len) s -= cutLegs[k++].len;
  const l = cutLegs[k];
  return [l.a + l.dx * s / l.len, l.b + l.dz * s / l.len];
}
/** The tally board, in front of the pit where you stop to look at it. */
export const CUT_TALLY = { x: -6.1, z: 77.6, yaw: CUT_LIFT.yaw } as const;
/** The ring the cage comes down in: how wide, how much of it the fenced pit takes up, and how near you stand to knock on the fence (always inside the ring). */
export const CUT_RING = { r: 2.4, pit: 1.4, knock: 2.15 } as const;
/** Lanterns on the cable, metres in: close enough that the next is always in view. */
export const CUT_LANTERNS: readonly number[] = Array.from({ length: 9 }, (_, i) => 4 + i * 8.2);
/** The signposts: one where the first hall goes on, one at the fork in the Old Workings, each facing whoever comes from the mouth. */
export const CUT_SIGNS: readonly { x: number; z: number; yaw: number }[] = [{ x: -3.2, z: 28.6, yaw: Math.PI - 0.25 }, { x: 5.4, z: 45.4, yaw: Math.PI + 0.3 }];
