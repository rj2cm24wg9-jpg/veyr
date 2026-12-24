import { BOSSES } from "../data/bosses.ts";
import { CASTLE_DOOR, PATH_MAIN, PATH_SHRINE } from "../world/layout.ts";

/**
 * The way from Cookie to Bram: lantern posts down the castle hill, a paw board where the road turns off, and more lanterns
 * up to the edge of his stones. They stand dark until Cookie is down in this world and burn from then on, for everybody in
 * it; when Bram falls they turn green, from his stones back to the castle. Read from the world's own flags: nothing is
 * saved, asked of the realm, or gated.
 */
export type Post = { x: number; z: number; yaw: number };

/** where the grove road leaves the main one */
export const FORK = { x: PATH_SHRINE[0][0], z: PATH_SHRINE[0][1] };
const MAIN = { first: 156, last: 111, gap: 10.5, side: 2.9 };
// wide of the path: the lantern hangs over it, and the view comes along behind the player
const GROVE = { first: 7, gap: 7, side: 3.3 };
/** seconds from one lantern catching to the next, and for one to come up to full */
export const CATCH = 0.45, RISE = 0.6;

/** Points along a road, `gap` apart, each beside it by `side` on alternate hands and turned to face it. */
export function beside(path: readonly (readonly number[])[], first: number, gap: number, side: number, open: (x: number, z: number) => boolean): Post[] {
  const out: Post[] = [];
  let run = 0, next = first;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], d = Math.hypot(bx - ax, bz - az);
    run += d;
    if (!d || run < next) continue;
    next += gap;
    const nx = -(bz - az) / d, nz = (bx - ax) / d, hand = out.length % 2 ? -1 : 1;
    // a tree or a wall in the way: a little further out, then the other hand
    const spot = [hand, -hand].flatMap((h) => [0, 0.5, 1].map((more) => h * (side + more))).map((o) => ({ x: bx + nx * o, z: bz + nz * o, o })).find((p) => open(p.x, p.z));
    if (spot) out.push({ x: spot.x, z: spot.z, yaw: Math.atan2(-nx * spot.o, -nz * spot.o) });
  }
  return out;
}

/** The posts in the order a player walks past them from the castle; `board` is the one at the turning. */
export function bramRoad(open: (x: number, z: number) => boolean = () => true): { posts: Post[]; board: number } {
  const down = PATH_MAIN.filter(([, z]) => z <= MAIN.first && z >= MAIN.last).slice().reverse();
  const hill = beside(down, 0.1, MAIN.gap, MAIN.side, open);
  // past the turning on its far corner, so that it is ahead of whoever comes down the hill
  const corner = [[3.4, -2.2], [3.9, -2.6], [3, -2.8], [4.6, -2.4]].map(([dx, dz]) => ({ x: FORK.x + dx, z: FORK.z + dz, yaw: -Math.PI / 2 })).find((p) => open(p.x, p.z)) ?? { x: FORK.x + 3.4, z: FORK.z - 2.2, yaw: -Math.PI / 2 };
  const ring = BOSSES.bram.r + 1.5;
  const grove = beside(PATH_SHRINE, GROVE.first, GROVE.gap, GROVE.side, open).filter((p) => Math.hypot(p.x - BOSSES.bram.x, p.z - BOSSES.bram.z) > ring);
  return { posts: [...hill, corner, ...grove], board: hill.length };
}

/** How bright each lantern is, `since` seconds after the first caught: one after another, away from the castle. */
export const litAt = (since: number, i: number) => Math.max(0, Math.min(1, (since - i * CATCH) / RISE));

/** How green each is, `since` seconds after the first turned: from Bram's stones back towards the castle. */
export const greenAt = (since: number, i: number, posts: number) => litAt(since, posts - 1 - i);

export const BOARD_LINES = {
  dark: "A bear's paw in lime wash, pointing off the road. The lantern over it is cold.",
  stands: "A bear's paw in lime wash. The lanterns go on to the old stones, where Bram keeps his watch.",
  fallen: "A bear's paw in lime wash. It is quiet up at the old stones now, and the lanterns burn green. Somebody has been carrying roses up there.",
} as const;
/**
 * Whether there is anyone placed to see the first one catch: out of the castle's doorway, where the view is all wall, or
 * lingering in it for a while.
 */
export const watching = (x: number, z: number, out: number) => out > 1 && (Math.hypot(x - CASTLE_DOOR.x, z - CASTLE_DOOR.z) > 7.5 || out > 9);
/** What is said as the first of them catches, wherever in the forest or the village the player is. */
export const HILL_LINE = "One after another, lanterns are catching on the castle hill.";
/** How much of a lantern's halo is left this far from the eye: right by it, it would be a disc over the screen. */
export const haloAt = (away: number) => Math.max(0, Math.min(1, (away - 2.5) / 4));
/** Whether the view has been the player's own for long enough since Bram fell: longer while his prize is still to come. */
export const calmEnough = (calm: number, owed: boolean) => calm > (owed ? 6 : 0.4);
/** What is said as the first of them turns. */
export const GREEN_LINE = "The lanterns are turning green, from the old stones all the way down the hill.";
