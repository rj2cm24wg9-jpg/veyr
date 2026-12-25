/**
 * WATER-01: the herons of Hearthfen. Each keeps a stretch of the stream: it stands in the shallows by a pool with its
 * nose to the water, stabs now and then, and after a while flaps heavily on to its next pool. Come near and it is up
 * and away with a croak, over the water, to whichever of its pools lies furthest from trouble.
 *
 * Where it stands, when it moves on and when it stabs all go by the clock on the wall, so every player sees the same
 * bird; being put up is worked out on each screen from the bodies seen there, and it is back with the clock
 * soon after they have gone. Nothing is saved or sent. It is drawn with the trout (engine/riverlife.ts), at no draw call of its own.
 */
import type { Pool } from "./shoals.ts";
import { downstream, type Station } from "./river.ts";

/** Drawn at once at most, and from how far. */
export const HERONS = 2;
export const HERON_SEEN = 55;
/** How near somebody comes before it goes; metres a second on the wing; how high it goes; seconds between moves; seconds it stays away once put up; and how much larger than life, to be made out from the far bank. */
export const HERON = { size: 1.4, shy: 7.5, speed: 6.5, high: 4.2, stay: 80, wary: 20 };
/** A stab: seconds from first to last, and when in that the bill is in the water. */
export const STAB = { time: 1.3, at: 0.2 };

export type Stance = { along: number; across: number; x: number; y: number; z: number; /** faces the stream */ yaw: number; line: readonly Station[]; seed: number };
export type Bird = {
  x: number; y: number; z: number; yaw: number;
  /** 0 standing with wings shut, 1 on the wing */ wing: number;
  /** 0 upright, 1 with its bill in the water */ stab: number;
  /** what it did this frame */ mark: "" | "up" | "stab" | "down";
  /** where the bill went in */ bx: number; bz: number;
};

const hash = (n: number) => {
  const s = Math.sin(n * 91.7 + 47.3) * 24634.6345;
  return s - Math.floor(s);
};
const ease = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

/** The shallows beside each pool where a heron could stand, shared out three or so to a bird. `wet` is 0..1, how much of a place is water. */
export function stances(pools: readonly Pool[], wet: (x: number, z: number) => number, free: (x: number, z: number) => boolean): Stance[][] {
  const out: Stance[][] = [];
  for (const line of new Set(pools.map((p) => p.line))) {
    const all: Stance[] = [];
    for (const p of pools) {
      if (p.line !== line) continue;
      const s = downstream(line, p.along), first = hash(p.seed) < 0.5 ? -1 : 1;
      for (const side of [first, -first]) {
        let o = 0;
        const at = (d: number): [number, number] => [s.x - s.tz * side * d, s.z + s.tx * side * d];
        while (o < 15 && wet(...at(o)) > 0.62) o += 0.15;
        const [x, z] = at(o);
        if (o < 0.6 || o >= 15 || wet(x, z) < 0.4 || !free(x, z)) continue;
        all.push({ along: p.along, across: side * o, x, y: s.y, z, yaw: Math.atan2(s.tz * side, -s.tx * side) + (hash(p.seed + 3) - 0.5) * 1.1, line, seed: p.seed });
        break;
      }
    }
    const birds = Math.floor(all.length / 3) || (all.length > 1 ? 1 : 0);
    for (let i = 0; i < birds; i++) out.push(all.slice(Math.floor((i * all.length) / birds), Math.floor(((i + 1) * all.length) / birds)));
  }
  return out;
}

export class Heron {
  readonly now: Bird = { x: 0, y: 0, z: 0, yaw: 0, wing: 0, stab: 0, mark: "", bx: 0, bz: 0 };
  readonly at: readonly Stance[];
  private here = 0;
  /** where it flies to, or -1 */
  private to = -1;
  private flown = 0;
  /** put up, so for so many seconds more not to be found where the clock says */
  private wary = 0;
  private stabs = NaN;
  private last = NaN;

  constructor(at: readonly Stance[]) {
    this.at = at;
  }

  update(clock: number, dt: number, bodies: readonly { x: number; z: number }[]): Bird {
    const b = this.now, seed = this.at[0].seed;
    b.mark = "";
    const t = clock + hash(seed) * HERON.stay, n = Math.floor(t / HERON.stay);
    const due = Math.floor(hash(seed + (n % 1009) * 2.3) * this.at.length);
    // only now come into sight: it has been standing there all along
    if (!(Math.abs(clock - this.last) < 3)) { this.here = due; this.to = -1; this.wary = 0; this.stabs = NaN; }
    // by the clock, not the frame: on a screen that stutters it is back when it is back for everybody else
    else dt = clock - this.last;
    this.last = clock;
    this.wary = Math.max(0, this.wary - dt);
    const room = (i: number) => bodies.reduce((m, p) => Math.min(m, Math.hypot(p.x - this.at[i].x, p.z - this.at[i].z)), 99);
    if (this.to < 0) {
      if (room(this.here) < HERON.shy) {
        let best = -1, most = 0;
        this.at.forEach((_, i) => { const r = i === this.here ? 0 : room(i); if (r > most) { most = r; best = i; } });
        this.to = best;
        this.wary = HERON.wary;
        b.mark = "up";
      } else if (due !== this.here && this.wary <= 0 && room(due) > HERON.shy + 4) this.to = due;
      this.flown = 0;
    }
    const a = this.at[this.here];
    b.stab = 0;
    if (this.to >= 0) {
      const c = this.at[this.to], time = Math.abs(c.along - a.along) / HERON.speed + 1.6;
      this.flown = Math.min(time, this.flown + dt);
      const k = this.flown / time, go = k * 0.7 + ease(k) * 0.3;
      // up over the middle of the stream, along it, and down on the other shallows
      const out = ease(this.flown / 1.8) * ease((time - this.flown) / 1.8);
      const s = downstream(a.line, a.along + (c.along - a.along) * go), across = (a.across + (c.across - a.across) * ease(k)) * (1 - out * 0.8);
      const x = s.x - s.tz * across, z = s.z + s.tx * across;
      const dx = x - b.x, dz = z - b.z;
      b.x = x;
      b.z = z;
      const ground = a.y + (c.y - a.y) * k;
      b.y = Math.max(s.y, ground) * out + ground * (1 - out) + HERON.high * ease(this.flown / 2.6) * ease((time - this.flown) / 2.6);
      b.wing = ease(this.flown / 0.35) * ease((time - this.flown) / 0.45);
      const far = time - this.flown < 0.7 ? c.yaw : Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : b.yaw;
      b.yaw += Math.atan2(Math.sin(far - b.yaw), Math.cos(far - b.yaw)) * Math.min(1, dt * 5);
      if (k >= 1) { this.here = this.to; this.to = -1; this.stabs = NaN; b.mark = "down"; }
      return b;
    }
    b.x = a.x;
    b.y = a.y;
    b.z = a.z;
    b.wing = 0;
    // it turns its whole self a little, slowly, looking the water over
    const face = a.yaw + Math.sin(clock * 0.09 + seed) * 0.35;
    const turn = Math.atan2(Math.sin(face - b.yaw), Math.cos(face - b.yaw));
    b.yaw = Number.isNaN(this.stabs) && Math.abs(turn) > 1.2 ? face : b.yaw + turn * Math.min(1, dt * 3);
    const every = 13 + hash(seed + 5) * 9, w = clock + hash(seed + 6) * every, m = Math.floor(w / every), u = w - m * every;
    if (u < STAB.time) b.stab = u < STAB.at ? (u / STAB.at) ** 2 : 1 - ease((u - STAB.at - 0.2) / (STAB.time - STAB.at - 0.2));
    const hit = u >= STAB.at ? m : m - 1;
    if (hit !== this.stabs) {
      if (hit === this.stabs + 1) {
        b.mark = "stab";
        b.bx = b.x + Math.sin(b.yaw) * 0.59 * HERON.size;
        b.bz = b.z + Math.cos(b.yaw) * 0.59 * HERON.size;
      }
      this.stabs = hit;
    }
    return b;
  }
}

/** What a corner of it does: part 0 body, 1 neck and bill (then how far it goes, down and forward, in a stab), 2 leg. */
type Put = (p: number[], n: number[], c: number[], r: number[]) => number;

/** A standing heron, nose to +z, the water's face at 0. */
export function heronShape(put: Put, idx: number[]) {
  const grey = [0.27, 0.3, 0.35, 1], pale = [0.6, 0.6, 0.58, 1], ink = [0.035, 0.038, 0.055, 1], bill = [0.72, 0.42, 0.1, 1], shank = [0.2, 0.17, 0.09, 1];
  type Ring = { y: number; z: number; w: number; h: number; to?: [number, number] };
  // a tube through rings in the plane of its spine
  const tube = (rings: Ring[], sides: number, part: number, paint: (row: number, c: number) => number[]) => {
    const rows = rings.map((r, i) => {
      const p = rings[Math.max(0, i - 1)], q = rings[Math.min(rings.length - 1, i + 1)], l = Math.hypot(q.y - p.y, q.z - p.z);
      const ny = (q.z - p.z) / l, nz = -(q.y - p.y) / l;
      return Array.from({ length: sides }, (_, k) => {
        const a = (k / sides) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
        return put([s * r.w, r.y + ny * c * r.h, r.z + nz * c * r.h], [s, ny * c, nz * c], paint(i, c), [part, r.to ? r.to[0] - r.y : 0, r.to ? r.to[1] - r.z : 0, 0]);
      });
    });
    for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides;
      idx.push(rows[r][k], rows[r + 1][k], rows[r][j], rows[r][j], rows[r + 1][k], rows[r + 1][j]);
    }
  };
  tube([
    { y: 0.36, z: -0.36, w: 0.012, h: 0.01 }, { y: 0.43, z: -0.22, w: 0.06, h: 0.05 }, { y: 0.51, z: -0.04, w: 0.092, h: 0.105 },
    { y: 0.57, z: 0.1, w: 0.075, h: 0.09 }, { y: 0.6, z: 0.18, w: 0.03, h: 0.04 },
  ], 6, 0, (r, c) => (r === 0 ? ink : c < -0.4 ? pale : grey));
  tube([
    { y: 0.56, z: 0.12, w: 0.048, h: 0.052, to: [0.55, 0.13] }, { y: 0.67, z: 0.23, w: 0.034, h: 0.036, to: [0.52, 0.29] }, { y: 0.79, z: 0.19, w: 0.026, h: 0.028, to: [0.42, 0.42] },
    { y: 0.92, z: 0.18, w: 0.024, h: 0.025, to: [0.28, 0.5] }, { y: 0.975, z: 0.23, w: 0.032, h: 0.034, to: [0.18, 0.54] }, { y: 0.965, z: 0.31, w: 0.018, h: 0.02, to: [0.1, 0.56] },
  ], 5, 1, (r, c) => (r === 4 && c > 0.2 ? ink : pale));
  tube([{ y: 0.965, z: 0.305, w: 0.016, h: 0.017, to: [0.11, 0.56] }, { y: 0.94, z: 0.5, w: 0.002, h: 0.002, to: [-0.08, 0.59] }], 3, 1, () => bill);
  // the black plume off the back of the head
  const nape = [-0.75 + 0.06, 0.33, 0, 0];
  idx.push(...[[0.012, 0.99, 0.22], [-0.012, 0.99, 0.22], [0, 0.92, 0.05]].map((p) => put(p, [0, 1, 0], ink, [1, nape[0], nape[1], 0])));
  for (const s of [-1, 1]) {
    for (const [ax, az] of [[0.011, 0], [0, 0.011]]) {
      const leg = [[0.45, 0.02], [0.17, -0.02], [-0.32, 0.03]].flatMap(([y, z]) => [-1, 1].map((d) => put([s * 0.04 + ax * d, y, z + az * d], [az ? 1 : 0, 0.3, ax ? 1 : 0], shank, [2, 0, 0, 0])));
      for (const i of [0, 2]) idx.push(leg[i], leg[i + 1], leg[i + 2], leg[i + 1], leg[i + 3], leg[i + 2]);
    }
    // a broad grey wing, black behind and at the tip: [out, fore, aft]
    const rows = [[0.07, 0.15, -0.2], [0.34, 0.2, -0.17], [0.62, 0.17, -0.19], [0.92, -0.02, -0.17]].map(([x, fore, aft], i) =>
      [fore, (fore + aft) / 2, aft].map((z, j) => put([s * x, 0.58, z], [0, 1, 0], i === 3 || j === 2 ? ink : grey, [0, 0, 0, 0])));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) idx.push(rows[i][j], rows[i + 1][j], rows[i][j + 1], rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]);
  }
}

/** Its place in the vertex shader: `pB` is yaw, stab, wing. */
export const HERON_POSE = /* glsl */ `
  float reach = max(abs(position.x) - 0.095, 0.0), fly = pB.z;
  if (aRoot.x > 1.5) {
    // legs trail out behind
    float hang = 0.45 - position.y;
    lp.y = mix(position.y, 0.46 - hang * 0.12, fly);
    lp.z = mix(position.z, position.z - 0.12 - hang * 0.85, fly);
  } else if (aRoot.x > 0.5) {
    lp.yz += aRoot.yz * pB.y;
    // and the neck is folded back on the shoulders
    lp.y = mix(lp.y, 0.58 + (position.y - 0.56) * 0.16, fly);
    lp.z = mix(lp.z, 0.13 + (position.z - 0.12) * 1.25, fly);
  } else if (reach > 0.0) {
    lp.x = sign(position.x) * (0.095 + reach * mix(0.02, 1.0, fly));
    lp.y += mix(-0.07, reach * (0.12 + 0.75 * sin(uWTime * 12.5 + aSlot - reach * 1.3)), fly);
    lp.z -= (1.0 - fly) * reach * 0.2;
  }
  vFilm = vec3(-lp.y, 0.5, -1.0); // its shanks are lost in the water like the foot of a reed
  pB.y = 0.0;`;
