/**
 * WATER-01: coming over the ford. Fallen leaves show which way the stream runs and where it breaks over the stones;
 * they hurry there, and part round whoever stands in their way. Whoever gets from one bank to the other, by the stones
 * or wading beside them, has the lamp on the far cairn lit for them.
 *
 * Leaves keep to the clock, and a crossing is seen on each screen from the bodies there: nothing is sent or saved.
 */
import { CAIRN, type Ford } from "./ford.ts";
import type { River, Station } from "./river.ts";
import { downstream } from "./river.ts";

export const LEAVES = 7;
export const LAMPS = 2;
/** Seconds a lamp burns for a crossing. */
export const BURNS = 45;
/** Metres of stream, up and down, that the leaves are followed over. */
const RUN = 8;
/** How near a leaf comes to a body before it goes round. */
const ROUND = 0.75;
/** What the lamps keep to at night when nobody has crossed: enough to find the ford by. */
const PILOT = 0.5;

type Leaf = { x: number; y: number; z: number; yaw: number; pitch: number; size: number; /** pushed aside so far */ aside: number };
type Lamp = { x: number; y: number; z: number; glow: number; /** seconds it has left */ left: number; /** how much it calls: sparks stand over it, for whoever is a way off */ calls: number };
type Body = { x: number; z: number };

export class Crossing {
  readonly ford: Ford;
  readonly leaves: Leaf[] = Array.from({ length: LEAVES }, () => ({ x: 0, y: -99, z: 0, yaw: 0, pitch: 0, size: 0, aside: 0 }));
  readonly lamps: Lamp[];
  /** how many times anybody has come over, for tests and the debug hook */
  crossed = 0;
  /** the way for whoever plays here lies over the ford from this bank (engine/waymark.ts): its lamp burns */
  call: -1 | 0 | 1 = 0;
  readonly line: readonly Station[];
  private along: number;
  private speed: number;
  /** across the stream to each stone that lies awash: the ways through */
  private gaps: number[];
  private from = new WeakMap<object, { x: number; z: number; side: number }>();

  constructor(ford: Ford, river: River) {
    this.ford = ford;
    const c = river.courseBy(ford.at.x, ford.at.z);
    this.line = c.line;
    this.along = c.along;
    this.speed = Math.max(0.35, c.speed);
    const s = downstream(c.line, c.along);
    this.gaps = ford.stones.filter((q) => q.top < 0).map((q) => (q.z - s.z) * s.tx - (q.x - s.x) * s.tz);
    this.lamps = ford.cairns.map(({ x, z }) => ({ x, y: river.bedAt(x, z) + CAIRN, z, glow: 0, left: 0, calls: 0 }));
  }

  update(now: number, dt: number, bodies: readonly Body[], dark: number, lit: (l: Lamp) => void, over?: (b: Body, bank: number) => void) {
    for (const b of bodies) {
      const side = this.ford.side(b.x, b.z), was = this.from.get(b);
      if (side === null) { if (was) was.side = 0; continue; }
      if (!was) { this.from.set(b, { x: b.x, z: b.z, side }); continue; }
      // set down there is not come over
      if (Math.hypot(b.x - was.x, b.z - was.z) > 4) was.side = side;
      was.x = b.x;
      was.z = b.z;
      if (!side || side === was.side) continue;
      if (was.side) {
        const l = this.lamps[side > 0 ? 1 : 0];
        this.crossed++;
        if (l.left < BURNS - 3) lit(l);
        l.left = BURNS;
        over?.(b, side);
      }
      was.side = side;
    }
    for (const [i, l] of this.lamps.entries()) {
      l.left = Math.max(0, l.left - dt);
      // it catches quickly, and dies down over its last seconds
      const want = Math.max(Math.min(1, l.left / 4), this.call === (i ? 1 : -1) ? 1 : 0, dark > 0.5 ? PILOT : 0);
      l.glow += (want - l.glow) * (1 - Math.exp(-dt * (want > l.glow ? 5 : 1.5)));
      if (l.glow < 0.02) l.glow = 0;
      const calls = this.call === (i ? 1 : -1) ? 1 : 0;
      l.calls += (calls - l.calls) * (1 - Math.exp(-dt * 1.5));
      if (!calls && l.calls < 0.02) l.calls = 0;
    }
    const lasts = (2 * RUN) / this.speed;
    this.leaves.forEach((l, i) => {
      const turn = now / lasts + i / LEAVES, k = turn - Math.floor(turn), n = (Math.floor(turn) * 5 + i * 3) % 97;
      // slower as it comes to the stones, quick over them
      const run = (k * 2 - 1) * RUN, u = run - 0.8 * Math.exp(-((run + 1.1) ** 2) / 1.6) + 0.8 * Math.exp(-((run - 1.1) ** 2) / 1.6);
      const s = downstream(this.line, this.along + u);
      const gap = this.gaps[n % this.gaps.length] ?? 0;
      const wander = Math.sin(n * 2.7) * 1.1 + Math.sin(now * 0.5 + n) * 0.2, across = gap + wander * Math.min(1, Math.abs(u) / 4);
      const at = (off: number) => { l.x = s.x - s.tz * off; l.z = s.z + s.tx * off; };
      at(across + l.aside);
      let push = 0;
      for (const b of bodies) {
        const dx = l.x - b.x, dz = l.z - b.z, d = Math.hypot(dx, dz);
        if (d < ROUND) push += (dz * s.tx - dx * s.tz >= 0 ? 1 : -1) * (ROUND - d);
      }
      l.aside = push ? Math.max(-ROUND, Math.min(ROUND, l.aside + push * Math.min(1, dt * 12))) : l.aside * Math.exp(-dt * 0.8);
      at(across + l.aside);
      const over = Math.exp(-(u * u) / 0.5);
      l.y = s.y + 0.02 + over * 0.02;
      l.yaw = Math.atan2(s.tx, s.tz) + Math.sin(now * 0.7 + n) * 1.2 + u * 0.35;
      l.pitch = over * 0.45 * Math.sin(u * 3) + Math.sin(now * 2.1 + n) * 0.08;
      l.size = 1.25 * Math.min(1, Math.min(k, 1 - k) * 12);
    });
  }
}
