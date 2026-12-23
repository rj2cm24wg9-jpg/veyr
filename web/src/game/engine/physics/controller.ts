/**
 * PHYS-02: one body, walking, shoved and falling. Pure arithmetic: no scene, no clock. The world is handed in as
 * functions, so terrain, dug ground, decks, stairs and homestead floors all look alike from here.
 * Walls are swept by `travel` (systems/combat/body.ts); this adds height.
 */
import { travel } from "../../systems/combat/body.ts";
import { STEP_UP } from "../../world/excavation.ts";

export { STEP_UP };
/** heavier than the real 9.8, so that a drop from a roof reads as weight and not as floating */
export const GRAVITY = 18;
export const TERMINAL = 30;
/** a body on its feet follows the ground down this far in one step before it is falling: one dug block and a little */
export const SNAP_DOWN = 0.55;
/** a falling body is lifted onto a floor no higher above its feet than this: it cannot climb back onto a ledge it has missed */
export const AIR_STEP = 0.1;
/** how a shove dies away, and how quickly feet gain and lose speed: the numbers Game.ts has always used */
export const KNOCK_DECAY = 9;
const GAIN = 10;
const SHED = 14;
const AIR = 2;

export type Body = {
  x: number; y: number; z: number;
  /** speed from its own legs */
  vx: number; vz: number;
  /** speed from a shove or a lunge */
  kx: number; kz: number;
  vy: number;
  grounded: boolean;
  r: number;
  height: number;
};
export type World = {
  /** the highest floor these feet could stand on */
  floor: (x: number, z: number, feet: number) => number;
  /** water, a cave wall, the edge of the land */
  blocked: (x: number, z: number) => boolean;
  resolve: (x: number, z: number, r: number, feet: number) => { x: number; z: number };
  /** natural ground too steep to climb. Stairs and floors are never steep. */
  steep?: (x: number, z: number) => boolean;
  ceiling?: (x: number, z: number, feet: number) => number;
};

export const newBody = (x: number, y: number, z: number, r = 0.42, height = 1.8): Body =>
  ({ x, y, z, vx: 0, vz: 0, kx: 0, kz: 0, vy: 0, grounded: true, r, height });

/** Puts a body somewhere else, at rest. Every teleport, spawn and respawn goes through here, so no fall is carried over. */
export function place(b: Body, x: number, y: number, z: number) {
  Object.assign(b, { x, y, z, vx: 0, vz: 0, kx: 0, kz: 0, vy: 0, grounded: true });
}

/**
 * The up-and-down of one step above `floor`. Returns the speed of a landing, or 0. It is exact for any `h`, because far
 * animals are stepped as rarely as twice a second, and it needs only y, so a mirrored foe can run it too.
 */
export function fall(b: { y: number; vy: number; grounded: boolean }, floor: number, h: number): number {
  const drop = b.y - floor;
  if (drop <= 0 || (b.grounded && drop <= SNAP_DOWN)) {
    const hit = b.grounded ? 0 : Math.max(0, -b.vy);
    b.y = floor;
    b.vy = 0;
    b.grounded = true;
    return hit;
  }
  if (b.grounded) b.vy = 0;
  b.grounded = false;
  // free fall until the terminal speed, then steady
  const t = Math.min(h, Math.max(0, (b.vy + TERMINAL) / GRAVITY));
  const y = b.y + b.vy * t - 0.5 * GRAVITY * t * t - TERMINAL * (h - t);
  if (y > floor) {
    b.y = y;
    b.vy -= GRAVITY * t;
    return 0;
  }
  const hit = Math.min(TERMINAL, Math.sqrt(b.vy * b.vy + 2 * GRAVITY * drop));
  b.y = floor;
  b.vy = 0;
  b.grounded = true;
  return hit;
}

/**
 * One step of a body that wants to move at `want` (m/s). `carry` is ground covered by an action that sets its own pace,
 * such as a roll: it replaces the legs and the shove for this step. Returns the speed of a landing, or 0.
 */
export function stepBody(b: Body, want: { x: number; z: number }, w: World, h: number, carry?: { x: number; z: number }): number {
  const k = 1 - Math.exp(-h * (b.grounded ? (want.x || want.z ? GAIN : SHED) : AIR));
  b.vx += (want.x - b.vx) * k;
  b.vz += (want.z - b.vz) * k;
  const dx = carry ? carry.x : (b.vx + b.kx) * h;
  const dz = carry ? carry.z : (b.vz + b.kz) * h;
  b.kx *= Math.exp(-h * KNOCK_DECAY);
  b.kz *= Math.exp(-h * KNOCK_DECAY);
  const feet = b.y;
  // in the air only floors just above the feet are offered, so nothing is climbed on the way down
  const step = b.grounded ? STEP_UP : AIR_STEP;
  const floorAt = (x: number, z: number) => w.floor(x, z, feet - (STEP_UP - step));
  const low = (x: number, z: number) => w.ceiling !== undefined && w.ceiling(x, z, feet) - Math.max(floorAt(x, z), feet) < b.height;
  // a body already somewhere it may not be (knocked or fallen there) is let walk out
  const wasBarred = w.blocked(b.x, b.z);
  const wasSteep = w.steep?.(b.x, b.z) === true;
  const wasLow = low(b.x, b.z);
  // called even with no movement, so that a body standing inside a wall is still pushed out of it.
  // The floor under the feet before the move is used, so that a thin deck cannot be fallen through between two steps.
  const to = travel(b, dx, dz, b.r, {
    blocked: (x, z) => {
      if (!wasBarred && w.blocked(x, z)) return true;
      const f = floorAt(x, z);
      if (f - feet > step) return true;
      if (!wasSteep && f > feet + 1e-4 && w.steep?.(x, z)) return true;
      return !wasLow && low(x, z);
    },
    resolve: (x, z, r) => w.resolve(x, z, r, feet),
  });
  b.x = to.x;
  b.z = to.z;
  return fall(b, floorAt(b.x, b.z), h);
}

/** Ground covered by a roll between two moments of it (s). Exact, so it is the same at any frame rate. */
export function rollTravel(from: number, to: number, dur: number, mul: number): number {
  const at = (t: number) => {
    const k = Math.min(1, Math.max(0, t / dur));
    return 9 * dur * mul * (k - 0.275 * k * k);
  };
  return at(to) - at(from);
}

/**
 * A roll as the body clock sees it. Its own time runs in fixed steps, apart from the action's timer: a frame can hold
 * none, one or several steps, and the roll must cover the same ground whichever it is.
 */
export class Roll {
  private t = 0;
  private readonly dur: number;
  private readonly mul: number;
  constructor(dur: number, mul: number) {
    this.dur = dur;
    this.mul = mul;
  }
  get done() {
    return this.t >= this.dur;
  }
  /** ground covered in the next `h` seconds of the roll */
  next(h: number): number {
    const from = this.t;
    this.t += h;
    return rollTravel(from, this.t, this.dur, this.mul);
  }
}

/**
 * The single push of a lunge. The old code pushed on every frame from 95% of the hit time until the hit: once for some
 * weapons and twice for others at 60 frames a second, and a different number at other rates. This replays that window at
 * 60 and gives the whole of it once, so every weapon keeps the reach it has there.
 */
export function lungePush(perFrame: number, dur: number, hitAt: number): number {
  let at = 0;
  let n = 0;
  for (;;) {
    at += 1 / 60;
    if (at >= dur * hitAt * 0.95) n++;
    if (at >= dur * hitAt) return perFrame * n;
  }
}

/** Where a flying point first meets something solid on its way, or null. Looks every 7 cm: half the thinnest fence. */
export function firstHit(x: number, z: number, dx: number, dz: number, solid: (x: number, z: number) => boolean): { x: number; z: number } | null {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.07));
  for (let i = 1; i <= n; i++) {
    const px = x + (dx * i) / n;
    const pz = z + (dz * i) / n;
    if (solid(px, pz)) return { x: px, z: pz };
  }
  return null;
}
