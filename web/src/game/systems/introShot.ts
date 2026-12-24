import { near, sees, type Solid } from "./fallShot.ts";

/**
 * The first look at Cookie and at Bram: from between the boss and the hero, so that neither the hero, a mount nor a friend
 * stands in the picture, and from the side where no stone or letter block does.
 */
export type IntroView = { side: number; rad: number };

/** how far the view sweeps round, to either side of `side`, and how much nearer it comes meanwhile */
export const SWEEP = 0.16;
export const PUSH = 0.7;
/** the hero, a horse and air behind the view */
const BEHIND = 1.9;
const CLOSEST = 3.4;
const SIDES = [0.3, 0.5, 0.7, 0.9, 1.1, 1.3].flatMap((s) => [s, -s]);
/** half the width of a body that has to be seen whole */
const HALF = 0.9;

/** `toHero`: the bearing from the boss to the hero, `away` metres off. `want`: how far off the boss is best seen from. */
export function introView(hit: Solid, x: number, z: number, toHero: number, away: number, want: number): IntroView {
  const rad = Math.max(CLOSEST, Math.min(want, away - BEHIND));
  let best: IntroView = { side: SIDES[0], rad };
  let bestN = -Infinity;
  for (const side of SIDES) {
    // a hero nearer than the view can stand is beside it, not in front
    if (away < rad + 1 && Math.abs(side) < 0.7) continue;
    let n = 0;
    for (const k of [-1, 0, 1]) {
      const a = toHero + side + SWEEP * k, r = rad - (PUSH * (k + 1)) / 2;
      const vx = x + Math.sin(a) * r, vz = z + Math.cos(a) * r;
      n += near(hit, vx, vz, 0.6) ? -6 : sees(hit, vx, vz, x, z, 1.1, HALF);
    }
    n -= Math.abs(side);
    if (n > bestN) (best = { side, rad }), (bestN = n);
  }
  return best;
}

/** A name short enough for one line of a phone, and the rest of it under that. The boss's own bar keeps it whole. */
const TITLES: Record<string, [string, string]> = {
  cookie: ["Cookie", "Evil Toy Penguin Caller"],
  bram: ["Bram", "Warden of the Giant Forest"],
};
export const introTitle = (id: string): [string, string] | null => TITLES[id] ?? null;
