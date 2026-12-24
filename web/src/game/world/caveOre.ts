import { ORE_ROCK, WALKER } from "../data/caves.ts";

type Deposit = { x: number; z: number; max: number; showDamage: (left: number) => void };
type Solid = { circle: (x: number, z: number, r: number, on?: () => boolean) => unknown };

/**
 * Makes a cave's ore as solid as it looks: you walk round a deposit until it is mined out, then over its rubble. One that
 * grows back while somebody stands in the rubble waits for them to step off before it closes, so it never shuts on anyone.
 * Returns whether a point is in standing ore, for the camera.
 */
export function solidOre(nodes: readonly Deposit[], col: Solid, walkers: () => readonly { x: number; z: number }[]) {
  const clear = ORE_ROCK + WALKER;
  const stands = nodes.map((n) => {
    let left = n.max, open = false;
    const show = n.showDamage;
    n.showDamage = (now) => {
      if (now <= 0) open = true;
      else if (open && !walkers().some((w) => Math.hypot(w.x - n.x, w.z - n.z) < clear)) open = false;
      left = now;
      show(now);
    };
    const on = () => left > 0 && !open;
    col.circle(n.x, n.z, ORE_ROCK, on);
    return { n, on };
  });
  return (x: number, z: number) => stands.some(({ n, on }) => Math.hypot(x - n.x, z - n.z) < ORE_ROCK + 0.15 && on());
}

/** The nearest open floor to a point in the rock, looked for a step at a time out to 1.5 m. */
function wayOut(inside: (x: number, z: number) => boolean, x: number, z: number): [number, number] | null {
  for (let r = 0.1; r < 1.55; r += 0.1) for (let k = 0; k < 16; k++) {
    const nx = x + Math.cos(k * Math.PI / 8) * r, nz = z + Math.sin(k * Math.PI / 8) * r;
    if (inside(nx, nz)) return [nx, nz];
  }
  return null;
}

/**
 * The walls of a cave. Whatever stands beside a wall can push you a step into it, and from in there every way is wall: so
 * for someone already in the rock, a step that takes them no further from open floor is allowed.
 */
export const caveWall = (inside: (x: number, z: number) => boolean, walkers: () => readonly { x: number; z: number }[]) => (x: number, z: number) => {
  if (inside(x, z)) return false;
  const w = walkers().find((p) => Math.hypot(p.x - x, p.z - z) < 0.4 && !inside(p.x, p.z));
  const out = w && wayOut(inside, w.x, w.z);
  return !out || Math.hypot(out[0] - x, out[1] - z) > Math.hypot(out[0] - w.x, out[1] - w.z);
};
