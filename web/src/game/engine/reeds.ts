/**
 * WATER-01: the reed beds along Hearthfen's banks, and the moorhens that keep to them.
 *
 * Reeds stand where the bank meets the water, lean with the wind, part round whoever pushes through and swing back
 * behind them. A moorhen picks about on the water before a bed until somebody comes too near, then patters off along
 * the stream and pitches down some way on; when they have gone it swims home.
 *
 * This is the growing and the reckoning. It is drawn with the trout and the dragonflies (engine/riverlife.ts), so it adds
 * no draw call. Nothing here is saved, sent, hunted or in the way.
 */
import type { Station } from "./river.ts";

/** Reeds to a bed. */
export const REEDS = 38;
/** Beds further off than this are not drawn, by quality; they grow in over the last few metres rather than appear. */
export const BEDS_SEEN = { low: 23, medium: 34, high: 38 } as const;
/** Places at a time where reeds are held aside. */
export const PRESSES = 10;
const HELD = 4;
/** Seconds a reed takes to stand up again. */
export const SPRING = 1.5;
/** How near somebody comes before a moorhen is off, how far it goes, how long that takes, and how long it stays away. */
export const HEN = { shy: 4.6, off: 13, time: 2.3, wary: 9 };

export type Reed = { x: number; y: number; z: number; tall: number; /** which way its leaf hangs */ yaw: number; /** 0..1 */ seed: number; /** bears a brown head */ head: boolean };
export type Open = { x: number; y: number; z: number; tx: number; tz: number; clear: boolean };
export type Bed = { x: number; z: number; y: number; /** down the stream */ tx: number; tz: number; /** the bank it stands on, 1 or -1 */ side: number; /** the open water before it, so many metres down the stream, and whether a bird may come down there */ open: (off: number) => Open; seed: number; reeds: Reed[] };

const hash = (n: number) => {
  const s = Math.sin(n * 91.7 + 47.3) * 24634.6345;
  return s - Math.floor(s);
};

/**
 * Beds every `gap` metres of a course, first one bank and then the other, wherever `free` lets them stand. Each reed
 * finds the water's edge for itself, so a bed follows the bank round a bend.
 */
export function beds(line: readonly Station[], half: number, gap: number, seed: number, heightAt: (x: number, z: number) => number, free: (x: number, z: number) => boolean): Bed[] {
  const out: Bed[] = [];
  /** metres out from the middle of the stream to where the water is only `deep`, or 0 if the bank is not found */
  const edge = (s: Station, side: number, deep: number) => {
    const wet = (r: number) => s.y - heightAt(s.x - s.tz * r * side, s.z + s.tx * r * side) > deep;
    let near = 0.4, far = half + 1;
    if (!wet(near) || wet(far)) return 0;
    for (let i = 0; i < 8; i++) { const r = (near + far) / 2; if (wet(r)) near = r; else far = r; }
    return far;
  };
  const at = (along: number): Station => {
    let i = 1;
    while (i < line.length - 1 && line[i].along < along) i++;
    const a = line[i - 1], b = line[i], k = Math.min(1, Math.max(0, (along - a.along) / (b.along - a.along || 1)));
    const mix = (p: number, q: number) => p + (q - p) * k;
    return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), tx: mix(a.tx, b.tx), tz: mix(a.tz, b.tz), along };
  };
  const length = line[line.length - 1].along;
  for (let n = 0, along = gap * 0.5; along < length - 3; n++, along += gap) {
    const id = seed + n;
    const s = at(along + (hash(id) - 0.5) * gap * 0.4);
    const side = n % 2 ? 1 : -1;
    const r = edge(s, side, 0.12);
    if (!r) continue;
    const x = s.x - s.tz * r * side, z = s.z + s.tx * r * side;
    if (!free(x, z)) continue;
    const reeds: Reed[] = [];
    for (let k = 0; k < REEDS; k++) {
      const h = (j: number) => hash(id * 7.3 + k * 3.1 + j);
      // thickest in the middle of the bed
      const reach = (h(0) + h(1) - 1) * 2.3;
      const t = at(s.along + reach);
      const shore = edge(t, side, 0.5);
      if (!shore) continue;
      const rr = shore + h(2) * 0.95;
      const px = t.x - t.tz * rr * side, pz = t.z + t.tx * rr * side;
      const ground = heightAt(px, pz);
      if (ground > t.y + 0.22) continue; // too dry for it
      const thin = 1 - 0.4 * Math.abs(reach / 2.3);
      reeds.push({ x: px, y: ground - 0.05, z: pz, tall: (1.05 + h(3) * 0.75) * thin + Math.max(0, t.y - ground) * 0.6, yaw: h(4) * Math.PI * 2, seed: h(5), head: h(6) < 0.3 && thin > 0.7 });
    }
    if (reeds.length < REEDS * 0.5) continue;
    const swim = Math.max(0.3, edge(s, side, 0.5) - 0.75);
    const open = (off: number): Open => {
      const p = at(Math.min(length - 1, Math.max(1, s.along + off)));
      const px = p.x - p.tz * swim * side, pz = p.z + p.tx * swim * side;
      return { x: px, y: p.y, z: pz, tx: p.tx, tz: p.tz, clear: free(px, pz) };
    };
    out.push({ x, z, y: s.y, tx: s.tx, tz: s.tz, side, open, seed: id, reeds });
  }
  return out;
}

/** The places where reeds are held aside: the first four are bodies there now, the rest where they have just been. */
export class Presses {
  /** x, z (as `y`), seconds since anyone was there (as `z`), and 1 while it counts */
  readonly at: { x: number; y: number; z: number; w: number }[];
  private last = new WeakMap<object, { x: number; z: number }>();
  private next = 0;
  private live = 0;

  constructor(slots: { x: number; y: number; z: number; w: number }[]) { this.at = slots; }

  /** The nearest few bodies hold reeds aside where they are, and leave a wake that closes after them. */
  update(dt: number, bodies: readonly { x: number; z: number }[], near: (b: { x: number; z: number }) => boolean) {
    for (const p of this.at) { p.z += dt; if (p.z > SPRING) p.w = 0; }
    this.live = 0;
    for (const b of bodies) {
      if (!near(b)) { this.last.delete(b); continue; }
      const was = this.last.get(b);
      const gone = was ? Math.hypot(b.x - was.x, b.z - was.z) : 0;
      if (!was || gone > 4) this.last.set(b, { x: b.x, z: b.z });
      else if (gone > 0.7) {
        Object.assign(this.at[HELD + this.next], { x: was.x, y: was.z, z: 0, w: 1 });
        this.next = (this.next + 1) % (PRESSES - HELD);
        was.x = b.x;
        was.z = b.z;
      }
      if (this.live < HELD) Object.assign(this.at[this.live++], { x: b.x, y: b.z, z: 0, w: 1 });
    }
    for (let i = this.live; i < HELD; i++) this.at[i].w = 0;
  }
}

export type Hen = {
  x: number; y: number; z: number; yaw: number;
  /** 0 afloat, 1 in full flight */ wing: number;
  /** what it did this frame, for the water to answer: a foot on the face, or coming down */
  mark: "" | "patter" | "land";
};
type Mood = { /** metres down the stream from home */ off: number; from: number; to: number; /** seconds into a flight, or -1 */ up: number; calm: number; feet: number };

/** One moorhen. By the clock it only swims about its bed; flight comes of whoever this screen sees near it. */
export class Moorhen {
  readonly now: Hen = { x: 0, y: 0, z: 0, yaw: 0, wing: 0, mark: "" };
  private m: Mood = { off: 0, from: 0, to: 0, up: -1, calm: 0, feet: 0 };
  readonly bed: Bed;

  constructor(bed: Bed) { this.bed = bed; this.update(0, 0, []); }

  update(clock: number, dt: number, bodies: readonly { x: number; z: number }[]): Hen {
    const h = this.now, m = this.m, b = this.bed;
    h.mark = "";
    m.calm = Math.max(0, m.calm - dt);
    // about its own patch: a slow figure of eight, the same on every screen
    const t = clock * 0.16 + b.seed * 2.3;
    const drift = Math.sin(t) * 0.9, sway = Math.sin(t * 2) * 0.22;
    let swim = Math.cos(t) >= 0 ? 1 : -1;
    if (m.up < 0) {
      let near = HEN.shy, away = 0;
      for (const p of bodies) {
        const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz);
        if (d < near) { near = d; away = dx * b.tx + dz * b.tz >= 0 ? 1 : -1; }
      }
      if (away && m.calm < HEN.wary - 1) {
        m.up = 0;
        m.from = m.off;
        // on past them rather than for ever further from home
        m.to = Math.abs(m.off + away * HEN.off) > HEN.off * 1.6 ? m.off - away * HEN.off : m.off + away * HEN.off;
        for (let i = 0; i < 4 && !b.open(m.to).clear; i++) m.to += Math.sign(m.to - m.from) * 2;
        m.feet = 0;
        m.calm = HEN.wary;
      } else if (m.calm <= 0 && Math.abs(m.off) > 0.02) {
        const step = Math.min(Math.abs(m.off), dt * 0.7);
        m.off -= Math.sign(m.off) * step;
        swim = -Math.sign(m.off) || swim;
      }
    }
    let lift = 0;
    h.wing = 0;
    if (m.up >= 0) {
      m.up += dt;
      const k = Math.min(1, m.up / HEN.time);
      m.off = m.from + (m.to - m.from) * (k * k * (3 - 2 * k) * 0.35 + k * 0.65);
      // runs on the water before it is off it
      lift = 0.95 * Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 0.16) / 0.84))) ** 1.3;
      h.wing = Math.min(1, k * 9, (1 - k) * 7);
      swim = Math.sign(m.to - m.from);
      if (k < 0.34 && m.up > m.feet * 0.17) { m.feet++; h.mark = "patter"; }
      if (k >= 1) { m.up = -1; h.mark = "land"; }
    }
    const p = b.open(m.off + drift);
    // out from under the bank while it is off its own patch
    h.x = p.x - p.tz * sway;
    h.z = p.z + p.tx * sway;
    h.y = p.y + lift + (h.wing ? 0 : Math.sin(clock * 1.7 + b.seed) * 0.012);
    const yaw = Math.atan2(p.tx * swim, p.tz * swim);
    const turn = Math.atan2(Math.sin(yaw - h.yaw), Math.cos(yaw - h.yaw));
    h.yaw += turn * Math.min(1, dt * (h.wing ? 14 : 2.2));
    return h;
  }
}
