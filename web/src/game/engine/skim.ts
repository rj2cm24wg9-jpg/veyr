/**
 * WATER-01: a flat stone skimmed over the creek. Where it touches, and how often, follows from where it was thrown,
 * which way, and one number, so everyone who is told of the throw sees the same stone. It harms nothing, is kept
 * nowhere, and is worth nothing but the count.
 */
export const SKIM = {
  /** how near the bank, metres: open water has to begin this close in front, and run on this far */
  reach: 3.4, run: 1.6,
  /** metres a second as it leaves the hand, and how high the hand is */
  speed: 8.5, hand: 1.05,
  /** a hop shorter than this is not made: the stone goes under */
  least: 0.42,
  /** the most hops there can be */
  most: 12,
};
/** Seconds a stone that came ashore lies there, and one that sank goes down. */
const LIES = 3, SINKS = 0.55;

export type Throw = { x: number; y: number; z: number; yaw: number; seed: number };
/** The face of the water at a place, or null where there is none, or something dry stands in it. */
export type Face = (x: number, z: number) => number | null;
/** From one touch to the next. */
export type Leg = { t: number; dur: number; x0: number; y0: number; z0: number; x: number; y: number; z: number; arc: number };
export type Flight = { legs: Leg[]; /** times it rose again off the water */ skips: number; ashore: boolean; yaw: number; /** seconds till it is gone */ over: number };

const part = (n: number) => { const s = Math.sin(n * 91.7 + 17.3) * 24634.6345; return s - Math.floor(s); };

/** Metres to the first open water ahead, or null when there is none to throw at from here. */
export function open(x: number, z: number, yaw: number, face: Face): number | null {
  const sx = Math.sin(yaw), cz = Math.cos(yaw), wet = (d: number) => face(x + sx * d, z + cz * d) !== null;
  for (let d = 0.6; d <= SKIM.reach; d += 0.4) if (wet(d)) return wet(d + SKIM.run / 2) && wet(d + SKIM.run) ? d : null;
  return null;
}

export function skim(o: Throw, face: Face, ground: (x: number, z: number) => number): Flight | null {
  const first = open(o.x, o.z, o.yaw, face);
  if (first === null) return null;
  const sx = Math.sin(o.yaw), cz = Math.cos(o.yaw);
  const force = 0.8 + part(o.seed) * 0.5, keep = 0.66 + part(o.seed + 1) * 0.14;
  const legs: Leg[] = [];
  let x = o.x + sx * 0.45, y = Math.max(o.y + SKIM.hand, (face(o.x, o.z) ?? -Infinity) + 0.45), z = o.z + cz * 0.45, t = 0, speed = SKIM.speed, skips = 0, ashore = false;
  let len = Math.max(first + 0.7, 2) - 0.45, arc = 0.05;
  for (let i = 0; i <= SKIM.most; i++) {
    const nx = x + sx * len, nz = z + cz * len, w = face(nx, nz);
    const ny = w ?? ground(nx, nz) + 0.03;
    legs.push({ t, dur: len / speed, x0: x, y0: y, z0: z, x: nx, y: ny, z: nz, arc });
    t += len / speed;
    [x, y, z] = [nx, ny, nz];
    if (i > 0) skips++;
    if (w === null) { ashore = true; break; }
    len = i === 0 ? 3 * force : len * keep;
    if (len < SKIM.least) break;
    speed = Math.max(3, speed * 0.9);
    arc = 0.1 + len * 0.12;
  }
  return { legs, skips, ashore, yaw: o.yaw, over: t + (ashore ? LIES : SINKS) };
}

/** Where the stone is so many seconds after the throw. */
export function stoneAt(f: Flight, t: number, out: { x: number; y: number; z: number }) {
  let i = 0;
  while (i < f.legs.length - 1 && f.legs[i + 1].t <= t) i++;
  const l = f.legs[i], k = Math.min(1, Math.max(0, (t - l.t) / l.dur));
  out.x = l.x0 + (l.x - l.x0) * k;
  out.z = l.z0 + (l.z - l.z0) * k;
  out.y = l.y0 + (l.y - l.y0) * k * (i ? 1 : k) + l.arc * 4 * k * (1 - k);
  if (!f.ashore) out.y -= Math.max(0, t - l.t - l.dur) * 0.6;
  return out;
}

const COUNT = ["", "One skip", "Two skips", "Three skips", "Four skips", "Five skips", "Six skips", "Seven skips", "Eight skips", "Nine skips", "Ten skips", "Eleven skips", "Twelve skips"];
/** What the thrower is told. */
export function told(f: { skips: number; ashore: boolean }, best: number): string {
  if (!f.skips) return "It goes straight under.";
  const n = COUNT[f.skips] ?? f.skips + " skips";
  return n + (f.ashore ? ", and out on the far bank." : ".") + (best > 0 && f.skips > best ? " Your best yet." : "");
}
