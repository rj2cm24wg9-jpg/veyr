import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from "three";
import { lowTier } from "../engine/lowTier.ts";
import { DOVE_MESH, WING_MESH } from "./hearthfen-doves-meshes.ts";
import { stirred } from "./hearthfen-sway.ts";

/**
 * The market's doves. By day they feed on the old paving; walk in among them and they burst up, one after another, to
 * the stall's awning and the noticeboard's roof; leave them the ground and they come back down to it. They roost at dusk.
 *
 * Scenery only: nothing here is saved or sent, and each player puts up their own flock. The birds are the last corners
 * of the village's one signs mesh, moved here, so they add no draw.
 */
export type Place = { x: number; y: number; z: number };
type Doing = "feed" | "up" | "perch" | "down";
export type Dove = Place & { doing: Doing; yaw: number; pitch: number; /** wing: 0 folded, 1 spread */ open: number; /** the spread wing's lift, radians */ beat: number; nerve: number; wait: number; go: number; from: Place; to: Place; long: number; home: Place; perch: Place & { yaw: number } };

/** Everyone must be this far from the feeding ground, for this many seconds, before the first comes down. */
export const CLEAR = 6.5, SETTLE = 3.5;
/** They roost above this much night, and wake below this much. */
export const ROOST = 0.3, WAKE = 0.12;
const turn = (from: number, to: number, by: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-by, Math.min(by, d));
};

export class Flock {
  readonly birds: Dove[];
  private readonly mid: { x: number; z: number };
  private readonly ground: (x: number, z: number) => number;
  private calm = 0;
  private asleep = false;
  private met = false;
  private seed = 77;
  constructor(feed: readonly Place[], perches: readonly (Place & { yaw: number })[], ground: (x: number, z: number) => number) {
    this.ground = ground;
    this.mid = { x: feed.reduce((n, p) => n + p.x, 0) / feed.length, z: feed.reduce((n, p) => n + p.z, 0) / feed.length };
    this.birds = feed.map((home, i) => ({
      ...home, doing: "feed", yaw: this.r() * 6, pitch: 0, open: 0, beat: 0, nerve: 2.8 + this.r() * 1.2, wait: this.r() * 2, go: 0, from: home, to: home, long: 1, home, perch: perches[i],
    }));
  }
  private r() { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }

  /** Their perches have moved: whoever is up there flies across. */
  rest(perches: readonly (Place & { yaw: number })[]) { this.birds.forEach((b, i) => { b.perch = perches[i]; }); }

  step(dt: number, near: { x: number; z: number }, night: number) {
    this.asleep = night > (this.asleep ? WAKE : ROOST);
    const away = Math.hypot(near.x - this.mid.x, near.z - this.mid.z);
    if (!this.met) {
      this.met = true; // whoever arrives by night, or already among them, finds them on their perches
      if (this.asleep || away < CLEAR) for (const b of this.birds) this.sit(b);
    }
    this.calm = away > CLEAR && !this.asleep ? this.calm + dt : 0;
    const startled = this.birds.some((b) => b.doing === "feed" && Math.hypot(near.x - b.x, near.z - b.z) < b.nerve);
    this.birds.forEach((b, i) => {
      if (b.doing === "feed") {
        // one takes fright, and it runs through the rest from the nearest out
        if ((startled || this.asleep) && !b.go) b.go = 0.001 + (this.asleep ? this.r() * 4 : Math.hypot(near.x - b.x, near.z - b.z) * 0.09 + this.r() * 0.14);
        if (b.go && (b.go -= dt) <= 0) this.fly(b, b.perch, "up");
        else this.peck(b, dt);
      } else if (b.doing === "perch") {
        b.pitch = 0.04 * Math.sin((b.wait += dt) * 1.7);
        if (Math.hypot(b.perch.x - b.x, b.perch.y - b.y, b.perch.z - b.z) > 0.05) this.fly(b, b.perch, "up");
        else if (this.calm > SETTLE + i * 0.6) this.fly(b, b.home, "down");
      } else this.wing(b, dt);
    });
  }
  private sit(b: Dove) {
    Object.assign(b, { x: b.perch.x, y: b.perch.y, z: b.perch.z, yaw: b.perch.yaw, doing: "perch", open: 0, pitch: 0, go: 0 });
  }
  private fly(b: Dove, to: Place, doing: Doing) {
    const from = { x: b.x, y: b.y, z: b.z };
    Object.assign(b, { doing, from, to, go: 0, wait: 0, long: Math.max(0.9, Math.hypot(to.x - b.x, to.y - b.y, to.z - b.z) / (doing === "up" ? 4.6 : 3.2)) });
  }
  private wing(b: Dove, dt: number) {
    const t = Math.min(1, (b.wait += dt) / b.long), up = b.doing === "up";
    const ease = t * t * (3 - 2 * t), rise = up ? 1 - (1 - t) ** 2.4 : ease;
    const across = Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z), side = Math.sin(Math.PI * t) * 0.18 * (b.nerve > 3.4 ? 1 : -1);
    b.x = b.from.x + (b.to.x - b.from.x) * ease - (b.to.z - b.from.z) * side;
    b.z = b.from.z + (b.to.z - b.from.z) * ease + (b.to.x - b.from.x) * side;
    b.y = b.from.y + (b.to.y - b.from.y) * rise + Math.sin(Math.PI * t) * 0.55;
    if (across > 0.05) b.yaw = turn(b.yaw, Math.atan2(b.to.x - b.from.x, b.to.z - b.from.z), dt * 9);
    b.pitch = (up ? -0.7 : 0.25) * (1 - t) - 0.5 * Math.max(0, t - 0.75) * 4 * (1 - t);
    b.open = Math.min(1, t * 9, (1 - t) * 7);
    // hard strokes leaving the ground, a glide and a few braking beats coming back to it
    const work = up ? 1 : t < 0.25 || t > 0.72 ? 0.9 : 0.12;
    b.beat = 0.15 + work * 0.8 * Math.sin(b.wait * 46 + b.nerve * 9);
    if (t < 1) return;
    if (up) Object.assign(b, { ...b.to, doing: "perch", open: 0, pitch: 0, wait: 0 });
    else Object.assign(b, { y: this.ground(b.x, b.z), doing: "feed", open: 0, pitch: 0, wait: 0.4 + this.r() });
  }
  /** Three quick pecks, a look round, a few steps to the next crumb. */
  private peck(b: Dove, dt: number) {
    b.wait -= dt;
    if (b.wait > 0) b.pitch = b.wait < 1.1 ? 0.5 * Math.max(0, Math.sin(b.wait * 17)) : 0;
    else {
      const dx = b.to.x - b.x, dz = b.to.z - b.z, d = Math.hypot(dx, dz);
      b.pitch = 0;
      if (d < 0.05) {
        const a = this.r() * Math.PI * 2, far = Math.sqrt(this.r()) * 0.42;
        b.to = { x: b.home.x + Math.cos(a) * far, y: 0, z: b.home.z + Math.sin(a) * far };
        b.wait = 1.1 + this.r() * 1.6;
      } else {
        b.yaw = turn(b.yaw, Math.atan2(dx, dz), dt * 7);
        const go = Math.min(d, dt * 0.38);
        b.x += (dx / d) * go; b.z += (dz / d) * go;
        b.y = this.ground(b.x, b.z);
      }
    }
  }
}

const SIZE = 1.6;
/** One bird's corners as [x, y, z] runs: body, then right wing, then left. */
type Shape = { pos: Float32Array; nor: Float32Array; col: Float32Array; body: number; wing: number };

/** `unpack` is the market's own; `uv` is a plain white spot on the signs' sheet. */
export function buildDoves(unpack: (mesh: string) => BufferGeometry, uv: readonly [number, number], flock: Flock) {
  const part = (g: BufferGeometry, k: string) => g.getAttribute(k).array as Float32Array;
  const body = unpack(DOVE_MESH), wing = unpack(WING_MESH);
  const join = (k: string) => Float32Array.from([...part(body, k), ...part(wing, k), ...part(wing, k)]);
  const shape: Shape = { pos: join("position"), nor: join("normal"), col: join("color"), body: part(body, "position").length / 3, wing: part(wing, "position").length / 3 };
  const each = shape.body + shape.wing * 2, n = flock.birds.length;
  const geo = new BufferGeometry();
  const tint = [1.15, 0.85, 1.5, 1, 1.3, 0.9, 1.45, 1.1]; // soot to bone, bird by bird
  geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(n * each * 3), 3));
  geo.setAttribute("normal", new Float32BufferAttribute(new Float32Array(n * each * 3), 3));
  geo.setAttribute("uv", new Float32BufferAttribute(Array.from({ length: n * each }, () => uv).flat(), 2));
  geo.setAttribute("color", new Float32BufferAttribute(flock.birds.flatMap((_, i) => Array.from(shape.col, (c) => Math.min(1, c * tint[i % tint.length]))), 3));
  const m = new Matrix4(), q = new Matrix4(), w = new Matrix4(), p = new Vector3();
  const was = flock.birds.map((): number[] => []);
  let into: BufferAttribute | null = null, from = 0;
  /** Writes every bird that has stirred since last time into `at` and `nor`, from corner `first` on. */
  const pose = (at: BufferAttribute, nor: BufferAttribute, first: number) => {
    if (at !== into || first !== from) for (const w of was) w.length = 0;
    into = at; from = first;
    let lo = n, hi = 0;
    flock.birds.forEach((b, i) => {
      if (!stirred(was[i], [b.x, b.y, b.z, b.yaw, b.pitch, b.open, b.beat])) return;
      lo = Math.min(lo, i); hi = i + 1;
      // it dips and rears about its feet
      m.makeRotationY(b.yaw).setPosition(b.x, b.y, b.z).multiply(q.makeRotationX(b.pitch)).multiply(q.makeScale(SIZE, SIZE, SIZE));
      for (let k = 0; k < each; k++) {
        const right = k < shape.body + shape.wing, o = k * 3, to = first + i * each + k;
        if (k === shape.body || k === shape.body + shape.wing) {
          // shut, a wing lies back along the body; open, it beats about its root
          const s = right ? 1 : -1, shut = 1 - b.open;
          w.makeTranslation(s * 0.05, 0.145, 0).multiply(q.makeRotationZ(s * (b.beat * b.open - 0.95 * shut))).multiply(q.makeRotationY(s * 1.3 * shut));
          w.multiply(q.makeScale(s * (1 - 0.3 * shut), 1, 1 - 0.6 * shut));
          w.premultiply(m);
        }
        const by = k < shape.body ? m : w;
        p.set(shape.pos[o], shape.pos[o + 1], shape.pos[o + 2]).applyMatrix4(by);
        at.setXYZ(to, p.x, p.y, p.z);
        p.set(shape.nor[o], shape.nor[o + 1], shape.nor[o + 2]).transformDirection(by);
        p.y += 0.9; // feathers take the light softly, not as hard faces
        p.normalize();
        nor.setXYZ(to, p.x, p.y, p.z);
      }
    });
    if (hi > lo) for (const a of [at, nor]) { a.addUpdateRange((first + lo * each) * 3, (hi - lo) * each * 3); a.needsUpdate = true; }
  };
  pose(geo.getAttribute("position") as BufferAttribute, geo.getAttribute("normal") as BufferAttribute, 0);
  return { geo, corners: n * each, pose };
}

/** How many live here. */
export const doves = () => (lowTier() ? 5 : 8);
