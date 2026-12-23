import * as THREE from "three";
import { Roost, ROOST_BIRDS, type RoostEnv } from "./roost.ts";

/**
 * EN-02 carrion crows: a kill is seen and heard from far off. Crows fly in to any fresh carcass in the player's land and wheel
 * over it. While a wolf still guards it they stay up; once it is left alone they drop to feed; when a player walks in they
 * burst up and circle until the player has gone or the carcass is dressed. Visuals and sound only: nothing here is saved
 * or sent. Every client draws its own crows over the carcasses it already knows about, so other players see them too.
 * One instanced draw for all crows, none at all when nothing lies dead; wings beat in the vertex shader.
 */
export const PER_FLOCK = 5;
export const MAX_FLOCKS = 2;
/** seconds after a death before the first crows are on their way */
export const NOTICE = 4;
/** a player this close puts feeding crows up; they come down again once everyone is past CLEAR, after SETTLE quiet seconds */
export const STARTLE = 8;
export const CLEAR = 13;
export const SETTLE = 5;
/** a wolf this close to the carcass keeps them in the air */
export const GUARDED = 12;
/** a carcass further than this from the player gets no crows (fog hides them) */
export const REACH = 130;
/** crows roost once it is darker than this */
export const ROOST = 0.7;

export type Carrion = { key: string; x: number; y: number; z: number };
export type Around = { x: number; z: number };

/** The fresh carcasses in this player's land and the player themselves, as last heard: play/remote.ts tells dressing from reviving by them. */
export const lying: { carrion: readonly Carrion[]; me: (Around & { dead?: boolean }) | null } = { carrion: [], me: null };
export type Mood = "wheel" | "feed" | "leave";

export type Bird = { x: number; y: number; z: number; yaw: number; pitch: number; seed: number; flap: number; down: number; /** times the usual size, 0 when tucked out of sight; 1 when absent */ size?: number };
export type Flock = { key: string; x: number; y: number; z: number; mood: Mood; quiet: number; t: number; startled: number; birds: Bird[] };

const near = (list: readonly Around[], x: number, z: number, r: number) => list.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r);

export function makeFlock(c: Carrion, rand: () => number): Flock {
  const from = rand() * Math.PI * 2;
  const birds = Array.from({ length: PER_FLOCK }, (_, i): Bird => {
    const a = from + (rand() - 0.5) * 0.7;
    const d = 38 + i * 5 + rand() * 6;
    return { x: c.x + Math.sin(a) * d, y: c.y + 17 + rand() * 6, z: c.z + Math.cos(a) * d, yaw: a + Math.PI, pitch: 0, seed: rand(), flap: 1, down: 0 };
  });
  return { key: c.key, x: c.x, y: c.y, z: c.z, mood: "wheel", quiet: 0, t: 0, startled: 0, birds };
}

/** What the flock does next. Returns true on the frame a player puts it up. */
export function decide(f: Flock, dt: number, o: { there: boolean; dark: number; players: readonly Around[]; wolves: readonly Around[] }): boolean {
  f.t += dt;
  f.startled = Math.max(0, f.startled - dt);
  if (f.mood === "leave") return false;
  if (!o.there || o.dark > ROOST) {
    f.mood = "leave";
    f.t = 0;
    return false;
  }
  const guarded = near(o.wolves, f.x, f.z, GUARDED);
  if (f.mood === "feed") {
    const scared = near(o.players, f.x, f.z, STARTLE);
    if (!scared && !guarded) return false;
    f.mood = "wheel";
    f.quiet = 0;
    if (scared) f.startled = 1.6;
    return scared;
  }
  f.quiet = guarded || near(o.players, f.x, f.z, CLEAR) ? 0 : f.quiet + dt;
  // they circle long enough to be noticed before the first one drops
  if (f.quiet >= SETTLE && f.t >= 9) f.mood = "feed";
  return false;
}

/** Where bird `i` wants to be. */
export function perch(f: Flock, i: number, out: { x: number; y: number; z: number }) {
  const b = f.birds[i];
  const turn = (i / PER_FLOCK) * Math.PI * 2;
  if (f.mood === "feed") {
    const r = 0.95 + b.seed * 0.7;
    out.x = f.x + Math.sin(turn + b.seed) * r;
    out.z = f.z + Math.cos(turn + b.seed) * r;
    out.y = f.y;
  } else if (f.mood === "leave") {
    out.x = f.x + Math.sin(f.birds[0].seed * 6.28 + (b.seed - 0.5)) * 160;
    out.z = f.z + Math.cos(f.birds[0].seed * 6.28 + (b.seed - 0.5)) * 160;
    out.y = f.y + 34;
  } else {
    const a = turn + f.t * (0.62 + b.seed * 0.16);
    // low, under the forest canopy: higher, and leaves or the top of the screen hide them
    const r = 3.2 + b.seed * 3;
    out.x = f.x + Math.sin(a) * r;
    out.z = f.z + Math.cos(a) * r;
    out.y = f.y + 2.5 + b.seed * 1.5 + Math.sin(f.t * 0.7 + turn) * 0.3;
  }
  return out;
}

export type Goal = { x: number; y: number; z: number };
const goal: Goal = { x: 0, y: 0, z: 0 };
const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** One step of flight toward a goal; with `land` the bird folds its wings once it is there. */
export function steer(b: Bird, goal: Goal, dt: number, o: { t: number; top: number; land: boolean; glide: boolean }) {
  const dx = goal.x - b.x, dy = goal.y - b.y, dz = goal.z - b.z;
  const d = Math.hypot(dx, dy, dz);
  const step = Math.min(d, Math.min(o.top, 1.2 + d * 1.8) * dt);
  const landed = o.land && d < 0.06;
  if (d > 1e-4) {
    b.x += (dx / d) * step;
    b.y += (dy / d) * step;
    b.z += (dz / d) * step;
  }
  b.down += ((landed ? 1 : 0) - b.down) * Math.min(1, dt * 9);
  if (landed) {
    b.flap = 0;
    return;
  }
  if (Math.hypot(dx, dz) > 0.02) b.yaw = turnTo(b.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4));
  const climb = d > 0.01 ? dy / d : 0;
  b.pitch += (-climb * 0.6 - b.pitch) * Math.min(1, dt * 5);
  // hard beats when climbing, landing or startled; short glides while wheeling
  const glide = o.glide && d < 6 && Math.sin(o.t * 0.9 + b.seed * 12) > 0.1;
  b.flap += ((glide ? 0.12 : 1) - b.flap) * Math.min(1, dt * 6);
}

/** Moves every bird of a flock a step. `ground` gives the height a bird stands at. */
export function fly(f: Flock, dt: number, ground: (x: number, z: number) => number) {
  for (let i = 0; i < f.birds.length; i++) {
    const b = f.birds[i];
    perch(f, i, goal);
    if (f.mood === "feed") goal.y = ground(goal.x, goal.z);
    const wheeling = f.mood === "wheel" && Math.hypot(goal.x - b.x, goal.y - b.y, goal.z - b.z) < 6;
    steer(b, goal, dt, { t: f.t, top: f.startled > 0 ? 9.5 : wheeling ? 6.5 : 8.5, land: f.mood === "feed", glide: f.mood === "wheel" && f.startled <= 0 });
    if (b.flap === 0) {
      b.yaw = turnTo(b.yaw, Math.atan2(f.x - b.x, f.z - b.z), Math.min(1, dt * 5));
      // peck, look up, peck: each bird to its own beat
      const beat = Math.sin(f.t * (3.1 + b.seed * 2) + b.seed * 20);
      b.pitch += ((beat > 0.1 ? 0.75 : -0.1) - b.pitch) * Math.min(1, dt * 14);
    }
  }
}

/** A crow about 0.5 m long with a 1.05 m span, facing +z, standing on y = 0. `aWing`: side of a wing vertex and how far out it is. */
export function crowGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], wing: number[] = [];
  const c = new THREE.Color();
  const tri = (hex: number, v: number[][], w: number[] = [0, 0, 0]) => {
    c.setHex(hex);
    v.forEach((p, i) => { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); wing.push(w[i]); });
  };
  // black with a cool violet sheen on top, or they vanish against dark leaves
  const INK = 0x2a2931, BACK = 0x4b4957, BELLY = 0x19181d, BEAK = 0x55504a;
  // rings along the body: [z, y, half-width, half-height], tail to brow
  const rings = [[-0.17, 0.19, 0.025, 0.02], [-0.06, 0.2, 0.075, 0.07], [0.07, 0.22, 0.08, 0.08], [0.15, 0.27, 0.045, 0.05], [0.2, 0.3, 0.05, 0.05], [0.25, 0.3, 0.022, 0.024]];
  const SIDES = 6;
  const at = ([z, y, w, h]: number[], s: number) => {
    const a = (s / SIDES) * Math.PI * 2;
    return [Math.sin(a) * w, y + Math.cos(a) * h, z];
  };
  for (let r = 0; r + 1 < rings.length; r++)
    for (let s = 0; s < SIDES; s++) {
      const hex = s === 0 || s === SIDES - 1 ? BACK : s === 2 || s === 3 ? BELLY : INK;
      const [p, q, u, v] = [at(rings[r], s), at(rings[r], s + 1), at(rings[r + 1], s), at(rings[r + 1], s + 1)];
      tri(hex, [p, u, q]);
      tri(hex, [q, u, v]);
    }
  // beak, fanned tail, legs
  tri(BEAK, [[-0.018, 0.305, 0.245], [0, 0.285, 0.335], [0.018, 0.305, 0.245]]);
  tri(BEAK, [[-0.018, 0.29, 0.245], [0.018, 0.29, 0.245], [0, 0.285, 0.335]]);
  tri(INK, [[0, 0.2, -0.13], [0.065, 0.165, -0.33], [-0.065, 0.165, -0.33]]);
  for (const s of [-1, 1]) tri(BEAK, [[s * 0.03, 0.16, 0.02], [s * 0.042, 0, 0.045], [s * 0.022, 0, 0.0]]);
  // wings: an inner panel and a swept hand with split tip feathers
  for (const s of [-1, 1]) {
    const R1 = [s * 0.05, 0.255, 0.11], R2 = [s * 0.05, 0.25, -0.07], E1 = [s * 0.27, 0.265, 0.14], E2 = [s * 0.27, 0.255, -0.1];
    tri(BACK, [R1, E1, R2], [0, s * 0.27, 0]);
    tri(INK, [R2, E1, E2], [0, s * 0.27, s * 0.27]);
    tri(INK, [E1, [s * 0.53, 0.265, 0.02], E2], [s * 0.27, s * 0.53, s * 0.27]);
    tri(INK, [E1, [s * 0.5, 0.262, -0.08], E2], [s * 0.27, s * 0.5, s * 0.27]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aWing", new THREE.Float32BufferAttribute(wing, 1));
  g.computeVertexNormals();
  return g;
}

function crowMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    // aBeat: x the wing angle now, y how far the wings are folded (standing)
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aWing;\nattribute vec2 aBeat;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
if (aWing != 0.0) {
  float side = sign(aWing), out_ = abs(aWing);
  // the hand lags the arm, so the wing bends through the beat
  float a = aBeat.x * (out_ > 0.3 ? 0.72 : 1.0);
  vec3 open_ = vec3(side * (0.05 + (out_ - 0.05) * cos(a)), transformed.y + (out_ - 0.05) * sin(a), transformed.z);
  vec3 shut = vec3(side * (0.078 + 0.02 * out_), 0.235 - out_ * 0.06, transformed.z * 0.55 - out_ * 0.4);
  transformed = mix(open_, shut, aBeat.y);
}`);
  };
  m.customProgramCacheKey = () => "crow";
  return m;
}

export type CrowEnv = {
  carrion: readonly Carrion[];
  players: readonly Around[];
  wolves: readonly Around[];
  /** where this client's player stands */
  me: Around;
  dark: number;
  ground: (x: number, z: number) => number;
  caw: (x: number, y: number, z: number) => void;
  flush: (x: number, y: number, z: number) => void;
  /** the roost of this land, if it has one */
  roost?: Pick<RoostEnv, "phase" | "x" | "z" | "perches">;
};

const MAX = PER_FLOCK * MAX_FLOCKS + ROOST_BIRDS;

export class Crows {
  readonly mesh: THREE.InstancedMesh;
  readonly flocks: Flock[] = [];
  readonly roost: Roost;
  private beat = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
  /** carcasses seen, and for how long each has lain */
  private lain = new Map<string, number>();
  private cawT = 2;
  private o = new THREE.Object3D();

  private rand: () => number;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
    this.roost = new Roost(steer, rand);
    const g = crowGeometry();
    g.setAttribute("aBeat", this.beat.setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.InstancedMesh(g, crowMaterial(), MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.name = "crows";
    this.mesh.boundingSphere = new THREE.Sphere();
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.o.rotation.order = "YXZ";
  }

  update(dt: number, e: CrowEnv) {
    lying.carrion = e.carrion;
    lying.me = e.me;
    const live = new Set<string>();
    for (const c of e.carrion) {
      live.add(c.key);
      const t = (this.lain.get(c.key) ?? 0) + dt;
      this.lain.set(c.key, t);
      if (t < NOTICE || e.dark > ROOST || this.flocks.length >= MAX_FLOCKS || this.flocks.some((f) => f.key === c.key)) continue;
      if (Math.hypot(c.x - e.me.x, c.z - e.me.z) < REACH) this.flocks.push(makeFlock(c, this.rand));
    }
    for (const k of this.lain.keys()) if (!live.has(k)) this.lain.delete(k);
    if (e.roost) this.roost.update(dt, { ...e.roost, me: e.me, players: e.players, caw: e.caw, flush: e.flush });
    if (!this.flocks.length && !this.roost.drawn) {
      this.mesh.count = 0;
      this.mesh.visible = false;
      return;
    }
    for (let i = this.flocks.length - 1; i >= 0; i--) {
      const f = this.flocks[i];
      const far = Math.hypot(f.x - e.me.x, f.z - e.me.z) > REACH + 40;
      if (decide(f, dt, { there: live.has(f.key), dark: e.dark, players: e.players, wolves: e.wolves })) {
        e.flush(f.x, f.y + 1, f.z);
        this.cawT = 0.15;
      }
      if (far || (f.mood === "leave" && f.t > 11)) this.flocks.splice(i, 1);
      else fly(f, dt, e.ground);
    }
    this.cawT -= dt;
    const loud = this.flocks.find((f) => f.mood === "wheel") ?? this.flocks[0];
    if (this.cawT <= 0 && loud) {
      const b = loud.birds[Math.floor(this.rand() * PER_FLOCK)];
      e.caw(b.x, b.y, b.z);
      this.cawT = loud.startled > 0 ? 0.35 + this.rand() * 0.3 : (loud.mood === "feed" ? 6 : 3) + this.rand() * 3.5;
    }
    this.draw();
  }

  private draw() {
    const { o, mesh, beat } = this;
    let n = 0;
    let lx = Infinity, ly = Infinity, lz = Infinity, hx = -Infinity, hy = -Infinity, hz = -Infinity;
    const groups: { t: number; birds: Bird[] }[] = this.roost.drawn ? [...this.flocks, this.roost] : this.flocks;
    for (const f of groups)
      for (const b of f.birds) {
        o.position.set(b.x, b.y, b.z);
        o.rotation.set(b.pitch, b.yaw, 0);
        o.scale.setScalar((1.5 + b.seed * 0.3) * (b.size ?? 1) || 1e-4); // raven-sized, so they read at 20 m
        o.updateMatrix();
        mesh.setMatrixAt(n, o.matrix);
        beat.setXY(n, 0.12 + Math.sin(f.t * (15 + b.seed * 4) + b.seed * 9) * 0.85 * b.flap, b.down);
        lx = Math.min(lx, b.x); ly = Math.min(ly, b.y); lz = Math.min(lz, b.z);
        hx = Math.max(hx, b.x); hy = Math.max(hy, b.y); hz = Math.max(hz, b.z);
        n++;
      }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = beat.needsUpdate = true;
    // so a flock out of view costs no draw
    const s = mesh.boundingSphere!;
    s.center.set((lx + hx) / 2, (ly + hy) / 2, (lz + hz) / 2);
    s.radius = Math.hypot(hx - lx, hy - ly, hz - lz) / 2 + 1;
  }

  /** Another land or another world: nothing carries over. */
  clear() {
    lying.carrion = [];
    this.flocks.length = 0;
    this.lain.clear();
    this.roost.clear();
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  dispose() {
    lying.carrion = [];
    lying.me = null;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
