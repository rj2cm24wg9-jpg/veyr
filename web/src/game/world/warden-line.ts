import { BOSSES } from "../data/bosses.ts";
import { PATH_SHRINE } from "./layout.ts";

/**
 * Where Bram's ground begins, worked out from the fight itself: he wakes for a player who comes nearer to the shrine
 * than his ring less WAKE_IN (Game.ts, "arena"). warden-door.ts raises the roots on that circle and the root door just
 * outside it, so what looks like his ground is his ground.
 */
export const WAKE_IN = 1.5; // Game.ts; the test keeps them equal
export const GROVE = { x: BOSSES.bram.x, z: BOSSES.bram.z, r: BOSSES.bram.r - WAKE_IN } as const;

export type Spot = { x: number; z: number; yaw: number };

/** Metres inside his ground (negative: outside it, he sleeps on). */
export const within = (x: number, z: number) => GROVE.r - Math.hypot(x - GROVE.x, z - GROVE.z);

const LONG = PATH_SHRINE.slice(1).reduce((n, [x, z], i) => n + Math.hypot(x - PATH_SHRINE[i][0], z - PATH_SHRINE[i][1]), 0);
/** A point `s` metres along the shrine path from the fork, `side` metres to the left of someone walking in, facing back at them. */
export function toShrine(s: number, side = 0): Spot {
  let left = Math.min(s, LONG);
  for (let i = 1; ; i++) {
    const [ax, az] = PATH_SHRINE[i - 1], [bx, bz] = PATH_SHRINE[i];
    const d = Math.hypot(bx - ax, bz - az);
    if (left <= d || i === PATH_SHRINE.length - 1) {
      const dx = (bx - ax) / d, dz = (bz - az) / d;
      return { x: ax + dx * left + dz * side, z: az + dz * left - dx * side, yaw: Math.atan2(-dx, -dz) };
    }
    left -= d;
  }
}

/** How far along the path he wakes. */
export const WAKE_S = (() => {
  let s = 0;
  while (within(toShrine(s).x, toShrine(s).z) < 0) s += 0.05;
  return s;
})();
export const FOOT = 3.6; // the door's feet, either side of the path
export const DOOR: Spot = toShrine(WAKE_S - 3);
/** The wardens' old watch-post: the last safe ground, on the left of the path. */
export const POST_S = WAKE_S - 12.5;
export const WATCHPOST: Spot = (() => {
  const p = toShrine(POST_S, -4.7), look = toShrine(POST_S + 1);
  return { ...p, yaw: Math.atan2(look.x - p.x, look.z - p.z) };
})();

/** The miners' trail sign, just outside the door and turned to whoever comes out of it: the same sign waits by the lamps of the
 *  mine (shift-approach.ts), and its lamp is lit once Bram is beaten. It stands on the left as you come out: on the right it
 *  passed behind the quest on an upright phone. */
export const TRAIL: Spot = (() => {
  const p = toShrine(WAKE_S - 7.8, -4.2);
  return { ...p, yaw: p.yaw + Math.PI };
})();

/** How deep its post is set: a low waymark, no higher than the thigh, so that on an upright phone it stands below the quest and the compass, even from under the door, where the roots push the view up. */
export const TRAIL_SUNK = 0.74;
export const TRAIL_SIZE = 0.7;

/** Roots standing up beyond the old stones and leaning in. None behind the shrine from the path, where they would hide him. */
export const CLAWS: readonly (Spot & { size: number })[] = [0.55, 1.2, 1.9, 2.5, 4.08, 4.62, 5.15, 5.75].map((a, i) => {
  const r = 12.3 + 0.7 * Math.sin(i * 2.3);
  const x = GROVE.x + Math.cos(a) * r, z = GROVE.z + Math.sin(a) * r;
  return { x, z, yaw: Math.atan2(GROVE.x - x, GROVE.z - z), size: 0.95 + 0.3 * Math.abs(Math.sin(i * 1.7)) };
});

/** The waking roots: lines along the ground, thickest at the ring. `r` is the half-width at each point. */
export type Creeper = { pts: { x: number; z: number; r: number }[]; heave: number };
export const CREEPERS: readonly Creeper[] = (() => {
  const out: Creeper[] = [];
  // the ring itself: two strands that cross and part
  for (const k of [0, 1])
    out.push({ heave: 1, pts: Array.from({ length: 65 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2, r = GROVE.r + 0.12 + 0.2 * Math.sin(a * 9 + k * Math.PI);
      return { x: GROVE.x + Math.cos(a) * r, z: GROVE.z + Math.sin(a) * r, r: 0.17 + 0.05 * Math.sin(a * 13 + k * 2) };
    }) });
  // and out along both sides of the path, thinning towards the walker
  for (const side of [-1, 1]) {
    const from = side < 0 ? WAKE_S - 9.5 : WAKE_S - 6.5; // the right-hand one stops short of the waystone's place
    const n = 14;
    out.push({ heave: 0.5, pts: Array.from({ length: n + 1 }, (_, i) => {
      const s = from + ((WAKE_S - 0.3 - from) * i) / n;
      return { ...toShrine(s, side * (2.95 + 0.22 * Math.sin(s * 1.7 + side))), r: 0.03 + 0.15 * (i / n) };
    }) });
  }
  return out;
})();

/** Ground his roots have turned over: nothing small grows there, for `wide` metres more (Low, which needs the triangles back). */
export const barren = (x: number, z: number, wide = 0) => within(x, z) > -0.7 - wide || CREEPERS.slice(2).some((c) => c.pts.some((p) => Math.hypot(p.x - x, p.z - z) < 1.1 + wide)) || Math.hypot(x - WATCHPOST.x, z - WATCHPOST.z) < 3 + wide;
