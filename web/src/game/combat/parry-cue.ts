import * as THREE from "three";
import { tag } from "../engine/tag.ts";
import { type Answer, heroGuard, noteCall, PARRY_WINDOW } from "./hero-guard.ts";

/**
 * CB-04, the foe's half of a parry: when to raise the shield. While a blow that would reach you winds up, four amber
 * slivers close on the foe; they meet in a star for exactly the time a raised shield would turn it aside, longer with
 * each rank of Still Hand. Drawn on the foe and not the ground, so it reads in first person too.
 *
 * It reads the wind-up from the ground mark the foe already shows (engine/fx.ts Decal: progress, shape, place) and
 * never touches the foe. Every blow of a common foe (`FOE`) can be parried. Of a great foe's (`GREAT`) only the swings
 * can, and those are the ones drawn as a cone; what comes down a lane or in a ring wants your feet, and shows a red
 * cross from the start, whole for as long as a roll begun then is safe. parry-loop.test.ts holds the bosses to that.
 */

/** mobs.ts's own mark colour; bosses use others, and so do spells aimed at a spot. */
export const FOE = 0xd9663a;
/** Cookie, Boe and Finlay; Bram and the Shift Below; Finlay's last third and his riposte; Cookie's beam; Boe's pulse and dive */
export const GREAT: ReadonlySet<number> = new Set([0xd96a3a, 0xd8452a, 0xc0402a, 0xfff0c0, 0xe8b04a, 0xd8281a, 0xc8402a]);
/** Shots and spells: they fall on a marked spot, whoever stands there. The archer's arrow, the ooze's spit, webs, hexes and wails. */
export const AIMED: ReadonlySet<number> = new Set([0xffe0a0, 0x9ad070, 0xd8d8e8, 0x9a5ad8, 0x8ad8c8, 0x6aff9a, 0xd8f0ff, 0x9fb8ff]);
/** A broodmother calling her young is marked in the ooze's green, on her own spot, and hurts nobody: its radius (m). */
const BROOD = 2.2;
/**
 * The beasts that strike with their whole body: nothing lands when their mark fills, only when they reach you.
 * [the mark's length and half-width, how fast they leap (m/s), how long for (s), their radius, how long they wind up (s)], from play/mobs.ts.
 */
export type Leap = readonly [size: number, width: number, speed: number, lasts: number, radius: number, tell: number];
export const LEAPS: readonly Leap[] = [
  [4.8, 0.8, 11, 0.38, 0.55, 0.55], // wolf
  [13, 1.5, 12.5, 1.05, 1, 1.0], // horse
  [5, 0.8, 11, 0.38, 0.5, 0.55], // hound
  [8, 0.9, 11, 0.7, 0.6, 0.8], // boar
  [5.4, 0.9, 12, 0.38, 0.7, 0.55], // blackwolf
  [5.2, 0.85, 11.5, 0.38, 0.65, 0.55], // kennel_hound
  [4.4, 1, 9, 0.3, 0.7, 0.6], // spider
  [5.2, 0.8, 10, 0.36, 0.6, 0.6], // cave_spider
  [5.2, 0.9, 12, 0.38, 0.75, 0.6], // warg
  [4.6, 0.8, 10, 0.35, 0.6, 0.55], // gravewolf
  [8.5, 1.4, 16, 0.5, 0.95, 0.75], // bear
  [6.6, 0.9, 13, 0.35, 0.5, 0.5], // bat
];
/** how near a body strikes, past its own radius (m) */
const TOUCH = 0.75;

/** Which leap a mark belongs to. The wind-up tells a hound's pounce from a standard bearer's thrust, drawn alike. */
export const leapOf = (size: number, width: number, tell: number) => LEAPS.find((l) => Math.abs(l[0] - size) < 0.01 && Math.abs(l[1] - width) < 0.01 && Math.abs(l[5] - tell) < 0.1) ?? null;

/** Seconds from the leap until it reaches someone `d` away, or -1 if it falls short. The same sum as the leap itself. */
export function flight(l: Leap, d: number) {
  const dt = 1 / 60;
  let v = 0, x = 0;
  for (let t = 0; t < l[3]; t += dt) {
    if (d - x < l[4] + TOUCH) return t;
    v = Math.min(l[2], v + l[2] * 8 * dt);
    x += v * dt;
    v *= Math.exp(-2 * dt);
  }
  return -1;
}

const AMBER = new THREE.Color(0xff9a1f), RED = new THREE.Color(0xff2a14), SOOT = new THREE.Color(0x140a08);
const LAYERS = { parry: [[SOOT, 0.37, 0.105], [AMBER, 0.32, 0.075]], dodge: [[SOOT, 0.42, 0.17], [RED, 0.36, 0.12]] } as const;
/** a roll keeps you safe this long (`iframe` in Game.ts) */
const ROLL = 0.3;
const FOES = 3, EACH = 8;
/** how long before the star the slivers set out (s) */
const LEAD = 0.45;

export type Tell = { x: number; y: number; z: number; yaw: number; reach: number; half: number; lane: boolean; aimed: boolean; great: boolean; ring: boolean; progress: number; wants: Answer };

/** A foe's wind-up as its ground mark tells it, or null if the mark is hidden or no foe's blow. */
export function readTell(o: THREE.Object3D): Tell | null {
  const u = ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms;
  if (!o.visible || !u?.uP || !u.uShape) return null;
  const colour = (u.uC?.value as THREE.Color | undefined)?.getHex() ?? -1, great = GREAT.has(colour), aimed = AIMED.has(colour);
  if (!great && !aimed && colour !== FOE) return null;
  if (colour === 0x9ad070 && Math.abs(o.scale.z - BROOD) < 0.01) return null;
  const yaw = o.rotation.y, line = u.uShape.value === 2, reach = o.scale.z * (line ? 2 : 1), back = line ? reach / 2 : 0;
  return { x: o.position.x - Math.sin(yaw) * back, y: o.position.y, z: o.position.z - Math.cos(yaw) * back, yaw, reach, half: o.scale.x, lane: line, aimed, great, ring: u.uShape.value === 0, progress: u.uP.value, wants: aimed || (great && u.uShape.value !== 1) ? "dodge" : "parry" };
}

/** Whether the blow is meant for someone standing at x, z. */
export function threatens(t: Tell, x: number, z: number) {
  const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
  const ahead = (dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw)) / (d || 1);
  if (d >= t.reach + 0.8) return false;
  if (t.ring || d < 0.6) return true;
  // a lane is as wide as its charge; some bosses turn their cone round to draw it, and they face whoever they swing at
  return t.lane ? ahead > 0 && d * Math.sqrt(1 - Math.min(1, ahead * ahead)) < t.half + 0.8 : (t.great ? Math.abs(ahead) : ahead) > 0.5;
}

/** 0 when the slivers set out, 1 while the star is whole: a shield raised then parries. */
export const closing = (left: number, window: number) => (left <= window ? 1 : Math.max(0, 1 - (left - window) / LEAD));

type Seen = { mark: THREE.Object3D; at: number; rate: number; last: Tell | null; leap: Leap | null; air: number };

export class ParryCue {
  private seen: Seen[] = [];
  private look = 0;
  private mesh: THREE.InstancedMesh | null = null;
  private stale = 0;
  private eye = new THREE.Quaternion();
  private seat = new THREE.Vector3(0, 0, 6);
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private from = new THREE.Vector3();
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();

  step(hero: THREE.Object3D, dt: number) {
    let scene = hero;
    while (scene.parent) scene = scene.parent;
    if (scene === hero || dt <= 0) return;
    // the marks are pooled in the scene and never leave it, so new ones need no search every frame
    if ((this.look -= dt) <= 0) {
      this.look = 0.04;
      for (const c of scene.children)
        if ((c as THREE.Mesh).isMesh && ((c as THREE.Mesh).material as THREE.ShaderMaterial).uniforms?.uP && !this.seen.some((s) => s.mark === c)) this.seen.push({ mark: c, at: 1, rate: 0, last: null, leap: null, air: -1 });
    }
    hero.getWorldPosition(this.p);
    const { x, z } = this.p, window = PARRY_WINDOW + heroGuard.mark.wider;
    let n = 0;
    for (const s of this.seen) {
      const t = readTell(s.mark);
      // the mark filled and is gone (or is another foe's by now): a beast that strikes with its body has just leapt
      if (s.leap && s.rate && s.at + 2 * s.rate * dt >= 1 && (!t || t.progress >= 1 || t.progress < s.at)) s.air = 0;
      if (s.air >= 0) {
        s.air += dt;
        const to = this.reaches(s, x, z);
        if (to < s.air || heroGuard.clock - heroGuard.parryAt < s.air) s.air = -1;
        else if (n + EACH <= FOES * EACH) {
          const k = closing(to - s.air, window), at = s.last!, gone = Math.min(1, s.air / Math.max(to, dt)), d = Math.hypot(x - at.x, z - at.z);
          if (k > 0) noteCall("parry", 1);
          if (k > 0) n = this.star(scene, n, { ...at, x: at.x + (x - at.x) * gone * (1 - 1 / Math.max(d, 1)), z: at.z + (z - at.z) * gone * (1 - 1 / Math.max(d, 1)) }, x, z, k);
        }
      }
      if (!t || t.progress >= 1) { s.at = 1; s.rate = 0; continue; } // a full mark is a blow already loosed
      // how fast the mark fills says how long is left
      if (t.progress > s.at) s.rate = (t.progress - s.at) / dt;
      else if (t.progress < s.at) s.rate = 0;
      s.at = t.progress;
      if (s.air < 0) { s.last = t; s.leap = !t.great && t.lane && s.rate ? leapOf(t.reach, t.half, 1 / s.rate) : null; }
      if (!s.rate || n + EACH > FOES * EACH || !threatens(t, x, z)) continue;
      const wait = s.leap && s.air < 0 ? this.reaches(s, x, z) : 0;
      if (wait < 0) continue; // it will fall short
      const left = (1 - t.progress) / s.rate + wait, k = t.wants === "dodge" ? (left <= ROLL ? 1 : 0.9 * t.progress) : closing(left, window);
      if (k > 0) noteCall(t.wants, t.progress, t.aimed);
      if (k > 0) n = this.star(scene, n, t, x, z, k);
    }
    this.stale = 0;
    if (!this.mesh) return;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
  }

  /** How long after it leaps the beast reaches someone at x, z: -1 if it never does. */
  private reaches(s: Seen, x: number, z: number) {
    const t = s.last!, l = s.leap!, dx = x - t.x, dz = z - t.z, along = dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw);
    if (along < 0 || Math.abs(dx * Math.cos(t.yaw) - dz * Math.sin(t.yaw)) > l[4] + TOUCH) return -1;
    return flight(l, Math.hypot(dx, dz));
  }

  private star(scene: THREE.Object3D, n: number, t: Tell, x: number, z: number, k: number) {
    const mesh = this.mesh ??= this.make(scene);
    const d = Math.hypot(x - t.x, z - t.z) || 1, whole = k >= 1, dodge = t.wants === "dodge";
    this.p.set(t.x + (x - t.x) / d * 0.45, t.y + 1.05, t.z + (z - t.z) / d * 0.45);
    // a blow falling where you stand is shown just ahead of you, in either view
    if (dodge && d < 1.6) this.p.set(x, t.y + 1.05, z).add(this.right.set(0, 0, -1).applyQuaternion(this.eye).setY(0).normalize().multiplyScalar(1.6));
    // about the same on screen near and far, and in either view: it must not hide the foe, nor be lost across an arena
    const near = Math.min(2, Math.max(0.3, this.p.distanceTo(this.seat) / 6));
    const from = this.from.copy(this.p), right = this.right.set(1, 0, 0).applyQuaternion(this.eye), up = this.up.set(0, 1, 0).applyQuaternion(this.eye);
    // two layers, soot under amber; whole, the star is half as big again
    for (const [colour, long, wide] of LAYERS[t.wants])
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + (dodge ? Math.PI / 4 : Math.PI / 4 * (1 - k)), grow = whole ? 1.5 : 1, far = (dodge ? 0.19 : 0.17 + 0.5 * (1 - k)) * grow * near, size = (whole ? 1.5 : 0.6 + 0.4 * k) * near;
        this.q.setFromAxisAngle(Z, a).premultiply(this.eye);
        this.p.copy(from).addScaledVector(right, Math.cos(a) * far).addScaledVector(up, Math.sin(a) * far);
        mesh.setMatrixAt(n, this.m.compose(this.p, this.q, this.s.set(long * size, wide * size, 1)));
        mesh.setColorAt(n++, colour);
      }
    return n;
  }

  private make(scene: THREE.Object3D) {
    const mesh = tag(new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 4), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }), FOES * EACH), "fx", "shared");
    mesh.frustumCulled = false;
    mesh.renderOrder = 9;
    mesh.setColorAt(0, AMBER);
    mesh.onBeforeRender = (_r, _s, camera) => {
      camera.getWorldQuaternion(this.eye);
      camera.getWorldPosition(this.seat);
      // the hero stopped being posed on foot (mounted, or gone): nothing is left to warn
      if (++this.stale > 8) mesh.count = 0;
    };
    scene.add(mesh);
    return mesh;
  }
}
const Z = new THREE.Vector3(0, 0, 1);
