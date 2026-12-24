import { BOSSES } from "../data/bosses.ts";
import { PATH_SHRINE } from "../world/layout.ts";

/**
 * The belted oak: a broken tree by the grove road with a belt grown into it, and on the belt's plate a name. While Bram stands,
 * the ground answers it: roots heave out of the road, one after another, away to his stones. Once the grove is kept
 * (systems/groveKept.ts) the belt hangs there on his own stone, and the oak is in leaf. Nothing here is saved, asked or gated.
 */
export type Spot = { x: number; z: number };
export type Root = Spot & { yaw: number; size: number };

/** the road, a step at a time, with how far along it each is */
const ROAD = PATH_SHRINE.map(([x, z], i) => ({ x, z, run: 0, i }));
for (let i = 1; i < ROAD.length; i++) ROAD[i].run = ROAD[i - 1].run + Math.hypot(ROAD[i].x - ROAD[i - 1].x, ROAD[i].z - ROAD[i - 1].z);
const way = (i: number) => {
  const a = ROAD[Math.max(0, i - 1)], b = ROAD[Math.min(ROAD.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
};
/** how far along the road it would best stand: well past the turning, and well short of his ring */
const BEST = 15;
/** its trunk, and how far from the road's middle it may stand */
export const TRUNK = 1.05;
const SIDES = [3.7, 4.2, 4.8, 5.4];

/** how clear the view of the plate is from down the road: the nearest any lantern comes to the line of it */
const sight = (at: Spot, from: Spot, posts: readonly Spot[]) => {
  const dx = from.x - at.x, dz = from.z - at.z, d = dx * dx + dz * dz;
  return Math.min(...posts.map((p) => {
    const k = Math.max(0, Math.min(1, ((p.x - at.x) * dx + (p.z - at.z) * dz) / d));
    return Math.hypot(at.x + dx * k - p.x, at.z + dz * k - p.z);
  }));
};

/** Where it stands: the nearest place to the best one with room for it, clear of the lanterns; faces whoever walks up the road. */
export function oakSpot(open: (x: number, z: number) => boolean, posts: readonly Spot[]): Spot & { yaw: number } {
  const room = (x: number, z: number) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => open(x + dx * TRUNK, z + dz * TRUNK)) && posts.every((p) => Math.hypot(p.x - x, p.z - z) > 2.4);
  const found = ROAD.filter((p) => p.run > 8 && Math.hypot(p.x - BOSSES.bram.x, p.z - BOSSES.bram.z) > BOSSES.bram.r + 5)
    .flatMap((p) => SIDES.flatMap((o) => [o, -o].map((side) => ({ x: p.x - way(p.i).z * side, z: p.z + way(p.i).x * side, i: p.i, far: Math.abs(p.run - BEST) + (Math.abs(side) - SIDES[0]) * 2 }))))
    .sort((a, b) => a.far - b.far);
  const down = (p: { i: number }, by: number) => ({ x: ROAD[p.i].x - way(p.i).x * by, z: ROAD[p.i].z - way(p.i).z * by });
  const fits = found.filter((p) => room(p.x, p.z)), at = fits.find((p) => sight(p, down(p, 7), posts) > 1.5) ?? fits[0] ?? found[0], to = down(at, 5);
  return { x: at.x, z: at.z, yaw: Math.atan2(to.x - at.x, to.z - at.z) };
}

/** The roots, from beside the oak up to the edge of his ring, wandering a little across the road. */
export function roots(oak: Spot): Root[] {
  const from = ROAD.reduce((a, b) => (Math.hypot(b.x - oak.x, b.z - oak.z) < Math.hypot(a.x - oak.x, a.z - oak.z) ? b : a));
  const out: Root[] = [];
  let next = from.run;
  for (const p of ROAD) {
    if (p.run < next || Math.hypot(p.x - BOSSES.bram.x, p.z - BOSSES.bram.z) < BOSSES.bram.r - 1) continue;
    next = p.run + 1.5;
    const w = way(p.i), n = out.length, side = Math.sin(n * 1.9) * 0.55;
    out.push({ x: p.x - w.z * side, z: p.z + w.x * side, yaw: Math.atan2(-w.z, w.x) + Math.sin(n * 2.6) * 0.4, size: 1.35 + 0.45 * Math.abs(Math.sin(n * 1.3)) });
  }
  return out;
}

/** seconds from one root to the next; and up, held there, and down again */
export const STEP = 0.14, UP = 0.22, HOLD = 0.9, DOWN = 1;
/** how far out of the ground root `i` is, 0..1, `since` seconds after the first broke it */
export function heave(i: number, since: number): number {
  const t = since - i * STEP;
  if (t <= 0 || t >= UP + HOLD + DOWN) return 0;
  if (t < UP) return Math.sin((t / UP) * Math.PI * 0.5);
  return t < UP + HOLD ? 1 : 1 - ((t - UP - HOLD) / DOWN) ** 2;
}
export const over = (n: number) => (n - 1) * STEP + UP + HOLD + DOWN;

export const NEAR = 6.5;
export const OAK = {
  name: "The belted oak",
  place: "On the grove road",
  stir: "The road heaves. Roots, going under it, toward the old stones.",
  lines: {
    dark: [
      "A belt, buckled round an oak, and the oak has grown out over it. It would go twice round any man.",
      "There is a name on the plate: BRAM. The road goes on past, into the trees.",
    ],
    stands: [
      "A belt, buckled round an oak, and the oak has grown out over it. It would go twice round any man.",
      "There is a name on the plate. You say it aloud. \"Bram.\"",
    ],
    fallen: [
      "The belt is gone. There is a smooth ring round the oak where it sat, and new shoots all along it.",
      "They have hung it up at the old stones, with his name.",
    ],
  },
} as const;
