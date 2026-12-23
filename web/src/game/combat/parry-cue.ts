import * as THREE from "three";
import { tag } from "../engine/tag.ts";
import { heroGuard, PARRY_WINDOW } from "./hero-guard.ts";

/**
 * CB-04, the foe's half of a parry: when to raise the shield. While a blow that would reach you winds up, four amber
 * slivers close on the foe; they meet in a star for exactly the time a raised shield would turn it aside, longer with
 * each rank of Still Hand. Drawn on the foe and not the ground, so it reads in first person too.
 *
 * It reads the wind-up from the ground mark the foe already shows (engine/fx.ts Decal: progress, shape, place) and
 * never touches the foe. Only common foes' marks count (`FOE`): every blow of theirs can be parried, a boss's may not.
 */

/** mobs.ts's own mark colour; bosses use others, and so do spells aimed at a spot. */
export const FOE = 0xd9663a;
const AMBER = new THREE.Color(0xff9a1f), SOOT = new THREE.Color(0x140a08);
const LAYERS = [[SOOT, 0.37, 0.105], [AMBER, 0.32, 0.075]] as const;
const FOES = 3, EACH = 8;
/** how long before the star the slivers set out (s) */
const LEAD = 0.45;

export type Tell = { x: number; y: number; z: number; yaw: number; reach: number; ring: boolean; progress: number };

/** A foe's wind-up as its ground mark tells it, or null if the mark is hidden or not a common foe's. */
export function readTell(o: THREE.Object3D): Tell | null {
  const u = ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms;
  if (!o.visible || !u?.uP || !u.uShape || (u.uC?.value as THREE.Color | undefined)?.getHex() !== FOE) return null;
  const yaw = o.rotation.y, line = u.uShape.value === 2, reach = o.scale.z * (line ? 2 : 1), back = line ? reach / 2 : 0;
  return { x: o.position.x - Math.sin(yaw) * back, y: o.position.y, z: o.position.z - Math.cos(yaw) * back, yaw, reach, ring: u.uShape.value === 0, progress: u.uP.value };
}

/** Whether the blow is meant for someone standing at x, z. */
export function threatens(t: Tell, x: number, z: number) {
  const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
  return d < t.reach + 0.8 && (t.ring || d < 0.6 || (dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw)) / d > 0.5);
}

/** 0 when the slivers set out, 1 while the star is whole: a shield raised then parries. */
export const closing = (left: number, window: number) => (left <= window ? 1 : Math.max(0, 1 - (left - window) / LEAD));

type Seen = { mark: THREE.Object3D; at: number; rate: number };

export class ParryCue {
  private seen: Seen[] = [];
  private look = 0;
  private mesh: THREE.InstancedMesh | null = null;
  private stale = 0;
  private eye = new THREE.Quaternion();
  private seat = new THREE.Vector3(0, 0, 99);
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
        if ((c as THREE.Mesh).isMesh && ((c as THREE.Mesh).material as THREE.ShaderMaterial).uniforms?.uP && !this.seen.some((s) => s.mark === c)) this.seen.push({ mark: c, at: 1, rate: 0 });
    }
    hero.getWorldPosition(this.p);
    const { x, z } = this.p, window = PARRY_WINDOW + heroGuard.mark.wider;
    let n = 0;
    for (const s of this.seen) {
      const t = readTell(s.mark);
      if (!t || t.progress >= 1) { s.at = 1; s.rate = 0; continue; } // a full mark is a blow already loosed
      // how fast the mark fills says how long is left
      if (t.progress > s.at) s.rate = (t.progress - s.at) / dt;
      else if (t.progress < s.at) s.rate = 0;
      s.at = t.progress;
      if (!s.rate || n + EACH > FOES * EACH || !threatens(t, x, z)) continue;
      const k = closing((1 - t.progress) / s.rate, window);
      if (k > 0) n = this.star(scene, n, t, x, z, k);
    }
    this.stale = 0;
    if (!this.mesh) return;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
  }

  private star(scene: THREE.Object3D, n: number, t: Tell, x: number, z: number, k: number) {
    const mesh = this.mesh ??= this.make(scene);
    const d = Math.hypot(x - t.x, z - t.z) || 1, whole = k >= 1;
    this.p.set(t.x + (x - t.x) / d * 0.45, t.y + 1.05, t.z + (z - t.z) / d * 0.45);
    // about the same on screen from the hero's own eyes as from behind: it must not hide the foe
    const near = Math.min(1, Math.max(0.3, this.p.distanceTo(this.seat) / 6));
    const from = this.from.copy(this.p), right = this.right.set(1, 0, 0).applyQuaternion(this.eye), up = this.up.set(0, 1, 0).applyQuaternion(this.eye);
    // two layers, soot under amber; whole, the star is half as big again
    for (const [colour, long, wide] of LAYERS)
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4 * (1 - k), grow = whole ? 1.5 : 1, far = (0.17 + 0.5 * (1 - k)) * grow * near, size = (whole ? 1.5 : 0.6 + 0.4 * k) * near;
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
