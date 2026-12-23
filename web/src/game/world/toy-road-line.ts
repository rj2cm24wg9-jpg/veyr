import { PATH_MAIN } from "./layout.ts";
import { WAKE_S, toShrine, type Spot } from "./warden-line.ts";

/**
 * The road from Cookie's door to Bram's (toy-road.ts builds it): one root that comes up under the castle's step, keeps to
 * the right of the road as you walk away from it, rounds the fork and runs in under the root door. What Cookie sent down
 * the road stands along it. Everything keeps off the 2.8 m either side of the path that the layout protects.
 */
type P = { x: number; z: number };

const mainAt = (z: number, side: number): P => {
  const i = PATH_MAIN.findIndex((p) => p[1] >= z), [ax, az] = PATH_MAIN[i - 1], [bx, bz] = PATH_MAIN[i], k = (z - az) / (bz - az);
  const d = Math.hypot(bx - ax, bz - az);
  return { x: ax + (bx - ax) * k + ((bz - az) / d) * side, z: az + (bz - az) * k - ((bx - ax) / d) * side };
};

/** The root, a point every metre or so from the castle to the door; `s` is metres along it, `r` its half-width. */
export const RUN: readonly (P & { s: number; r: number })[] = (() => {
  const raw: P[] = [{ x: 6.4, z: 161.6 }, { x: 5.2, z: 158.8 }];
  for (let z = 156; z >= 117; z -= 3) raw.push(mainAt(z, 4 + 0.75 * Math.sin(z * 0.62)));
  raw.push({ x: 8.9, z: 113.6 }, { x: 11.9, z: 111.7 }); // the fork's corner, cut wide of the place for a waystone (8.6, 109.4)
  for (let s = 13.5; s < WAKE_S - 9.5; s += 3) raw.push(toShrine(s, -3.3 - 0.3 * Math.sin(s * 1.1)));
  raw.push(toShrine(WAKE_S - 9.2, -2.95));
  // rounded through those points
  const out: (P & { s: number; r: number })[] = [];
  let run = 0;
  for (let i = 0; i + 1 < raw.length; i++) {
    const [a, b, c, d] = [raw[Math.max(0, i - 1)], raw[i], raw[i + 1], raw[Math.min(raw.length - 1, i + 2)]];
    const n = 3;
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n, f = (p: number, q: number, u: number, v: number) => 0.5 * (2 * q + (u - p) * t + (2 * p - 5 * q + 4 * u - v) * t * t + (3 * q - p - 3 * u + v) * t * t * t);
      const x = f(a.x, b.x, c.x, d.x), z = f(a.z, b.z, c.z, d.z), last = out[out.length - 1];
      if (last) run += Math.hypot(x - last.x, z - last.z);
      out.push({ x, z, s: run, r: 0 });
    }
  }
  // it swims: up out of the earth in humps and all but under again between them, and thicker the nearer to him,
  // until it draws down to the width of the one that lies at his door
  return out.map((p) => ({ ...p, r: (0.24 + 0.1 * (p.s / run)) * (0.16 + 0.84 * Math.abs(Math.sin(p.s * 0.43 + 0.5)) ** 0.7) * Math.min(1, 0.12 + (run - p.s) / 5) }));
})();
export const RUN_LENGTH = RUN[RUN.length - 1].s;

const facing = (p: P, q: P, turn = 0): Spot => ({ x: p.x, z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z) + turn });
const road = (z: number, side: number, turn = 0) => facing(mainAt(z, side), mainAt(z - 3, side), turn);

/** Cookie's pull-along toys, all headed for Bram: whole by the castle, tipped and taken further on, and one that is still looking. */
export type Toy = Spot & { part: "horse" | "wagon" | "drum"; tip: number; sink: number; r: number };
export const TOYS: readonly Toy[] = [
  { part: "horse", ...road(149, 4.6), tip: 0, sink: 0, r: 0.6 },
  { part: "wagon", ...road(143.6, 4.8, 0.12), tip: 0.1, sink: 0.05, r: 0.75 },
  { part: "drum", ...road(131.5, 4.7, 0.5), tip: 0.35, sink: 0.2, r: 0.6 },
  { part: "horse", ...road(122.5, 5, -0.5), tip: 0.62, sink: 0.3, r: 0.7 },
  { part: "horse", ...facing({ x: 13.4, z: 113.4 }, toShrine(WAKE_S)), tip: -0.1, sink: 0.25, r: 0.6 },
];

/** Each toy's place along the root: when a pulse of the sap gets there, it stirs. */
export const TOY_S: readonly number[] = TOYS.map((t) => RUN.reduce((a, p) => (Math.hypot(p.x - t.x, p.z - t.z) < Math.hypot(a.x - t.x, a.z - t.z) ? p : a)).s);
/**
 * A stir: thrown forward, the way it is headed, then rocking back and forward until it stands again before the next pulse.
 * `lean` is in radians, for the first toy and the last (the nearer to Bram, the harder); `foot` is from its middle to the edge it rocks on.
 */
export const STIR = { lean: [0.13, 0.26], fade: 0.24, beat: 0.62, foot: 0.5 } as const;
export const leanOf = (i: number) => STIR.lean[0] + ((STIR.lean[1] - STIR.lean[0]) * i) / (TOYS.length - 1);
/** How far over a toy is, of its lean, when the pulse is `behind` metres past it. The shader in warden-door.ts does the same sum. */
export const stir = (behind: number) => Math.exp(-behind * STIR.fade) * Math.sin(behind * STIR.beat);

/** Roots risen beside the road, each larger than the last and all bent the way he is. */
export const BENT: readonly (Spot & { size: number })[] = [
  { ...road(136.5, 6.2), size: 0.62 }, { ...road(126.5, 6.6, -0.35), size: 0.85 }, { ...facing({ x: 11.2, z: 116.4 }, toShrine(WAKE_S)), size: 1.1 },
];

/** Nothing small grows along the root, for `wide` metres more on Low, which needs the triangles back. */
export const trodden = (x: number, z: number, wide = 0) => z > 100 && RUN.some((p) => Math.hypot(p.x - x, p.z - z) < 0.8 + wide) || TOYS.some((p) => Math.hypot(p.x - x, p.z - z) < 1.3 + wide);
