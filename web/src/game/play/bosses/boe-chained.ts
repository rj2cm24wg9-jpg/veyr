import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DisposeLater } from "../../engine/dispose";
import type { Decal } from "../../engine/fx";
import { loadModel } from "../../engine/models";
import { rimmed, type Rig } from "../../engine/rig";
import { tag } from "../../engine/tag";
import { ZONES } from "../../data/zones.ts";
import type { Boss, BossEnv } from "../bossapi";
import { SILENT } from "../env";
import { createBoe } from "./boe";
import { BURN_DMG, BURN_W, Chains, POST_R, POSTS, STUN, WHISTLE } from "./boe-chain.ts";

/**
 * Boe on his chains: the shipped fight (boe.ts), untouched, wearing a spaniel's body made in Blender and tied to two
 * anchor posts. The rules are in boe-chain.ts. He keeps his id, health, rewards, phases and network states; the posts
 * travel as one extra number in his snapshot, which older clients ignore.
 */

/** What this file uses of boe.ts's Boe beyond the Boss contract. */
type Hound = Omit<Boss, "st"> & { st: string; t: number; dur: number; rig: Rig; mat: THREE.MeshLambertMaterial; collar: THREE.Mesh };

export const BODY = "/models/kennel_boss_boe_a.glb";
const LINKS = 26, TAIL = 7, LINK = 0.3;
/** the chain is made off to a ring this high on the post */
const RING_Y = 1.75;

const paint = (g: THREE.BufferGeometry, hex: number, shade?: (x: number, y: number, z: number) => number) => {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute("uv");
  const p = n.getAttribute("position"), c = new THREE.Color(hex), a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
    a.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  n.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return n;
};
const merged = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!g) throw new Error("boe: merge failed");
  return g;
};
/** adzed oak: dark at the foot, uneven up the grain */
const grain = (x: number, y: number, z: number) => 0.62 + Math.min(1, y / 2.4) * 0.35 + Math.sin(Math.atan2(z, x) * 9 + y * 1.3) * 0.13;

function stump(): THREE.BufferGeometry[] {
  const parts = [paint(new THREE.CylinderGeometry(POST_R, POST_R * 1.12, 0.75, 9).translate(0, 0.37, 0), 0x6b4a30, grain)];
  // packing stones about the foot
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    parts.push(paint(new THREE.IcosahedronGeometry(0.2 + (i % 3) * 0.05, 0).scale(1.2, 0.75, 1).rotateY(a * 2).translate(Math.sin(a) * 0.55, 0.08, Math.cos(a) * 0.55), i % 2 ? 0x6a625c : 0x57504c));
  }
  return parts;
}
function standing() {
  const parts = stump();
  parts.push(paint(new THREE.CylinderGeometry(POST_R * 0.86, POST_R, 1.75, 9).translate(0, 1.6, 0), 0x6b4a30, grain));
  parts.push(paint(new THREE.ConeGeometry(POST_R * 0.9, 0.24, 9).translate(0, 2.58, 0), 0x7d5a3c));
  for (const y of [0.85, RING_Y, 2.3]) parts.push(paint(new THREE.CylinderGeometry(POST_R * 1.03, POST_R * 1.06, 0.16, 9).translate(0, y, 0), 0x3a3638));
  parts.push(paint(new THREE.TorusGeometry(0.15, 0.035, 5, 10).translate(0, RING_Y - 0.12, POST_R * 1.12), 0x8c6a34));
  return merged(parts);
}
function broken() {
  const parts = stump();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, h = 0.3 + (i % 3) * 0.17;
    parts.push(paint(new THREE.ConeGeometry(0.13, h, 4).translate(Math.sin(a) * 0.23, 0.72 + h / 2, Math.cos(a) * 0.23), 0xa8794c));
  }
  // the length that came away, lying where it fell
  const log = [paint(new THREE.CylinderGeometry(POST_R * 0.86, POST_R * 0.97, 1.6, 9), 0x6b4a30, (x, y, z) => grain(x, y + 1.2, z))];
  for (const y of [-0.05, 0.55]) log.push(paint(new THREE.CylinderGeometry(POST_R * 1.02, POST_R * 1.03, 0.16, 9).translate(0, y, 0), 0x3a3638));
  for (let i = 0; i < 5; i++) log.push(paint(new THREE.ConeGeometry(0.12, 0.35, 4).rotateX(Math.PI).translate(Math.sin(i * 1.26) * 0.2, -0.92, Math.cos(i * 1.26) * 0.2), 0xa8794c));
  for (const g of log) parts.push(g.rotateZ(1.47).rotateY(0.7).translate(1.15, 0.36, 0.7));
  return merged(parts);
}
/** A broad strap of red leather, studded, sized to the new neck. */
function strap() {
  const band = new THREE.CylinderGeometry(1, 1.04, 0.034, 26, 1, true);
  const inner = band.clone().scale(0.93, 1, 0.93);
  const ix = inner.index!;
  for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); }
  const parts = [paint(band, 0x8e1a14), paint(inner, 0x4a0d0a)];
  for (const y of [0.017, -0.017]) parts.push(paint(new THREE.TorusGeometry(0.985, 0.06, 4, 26).rotateX(Math.PI / 2).scale(1, 0.09, 1).translate(0, y, 0), 0x5e110d));
  for (const g of parts) g.scale(0.08, 1, 0.106);
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    parts.push(paint(new THREE.OctahedronGeometry(0.007, 0).translate(Math.sin(a) * 0.083, 0, Math.cos(a) * 0.109), 0xc89a3a));
  }
  const g = merged(parts);
  g.computeVertexNormals();
  return onNeck(g);
}
const onNeck = (g: THREE.BufferGeometry) => g.rotateX(0.24).translate(0, 0.04, 0.026);

class ChainedBoe implements Boss {
  private inner: Hound;
  private chains = new Chains();
  private prev = "dormant";
  private hit = new Set<object>();
  private ax: number;
  private az: number;
  private posts: THREE.Mesh[] = [];
  private geoUp = standing();
  private geoDown = broken();
  private postMat = rimmed(new THREE.MeshLambertMaterial({ vertexColors: true }));
  private link: THREE.InstancedMesh;
  private linkMat = rimmed(new THREE.MeshLambertMaterial({ color: 0x7c7476, emissive: 0xff3a10, emissiveIntensity: 0 }));
  private seal: THREE.Mesh;
  private sealMat = rimmed(new THREE.MeshLambertMaterial({ color: 0xc8963a, emissive: 0xffb040, emissiveIntensity: 0 }));
  /** the loose end of each sheared chain, dragged behind him */
  private ends = POSTS.map(() => new THREE.Vector3());
  private decals: (Decal | null)[] = POSTS.map(() => null);
  private col: BossEnv["col"];
  private whistling = false;
  private gone = false;

  constructor(private env: BossEnv, private parent: THREE.Object3D) {
    this.inner = createBoe(env, parent) as unknown as Hound;
    this.ax = ZONES[this.inner.def.zone].ox + this.inner.def.x;
    this.az = this.inner.def.z;
    this.col = env.col.scoped("boe-posts");
    POSTS.forEach(([x, z], i) => {
      const m = tag(new THREE.Mesh(this.geoUp, this.postMat), "prop");
      m.position.set(this.ax + x, env.groundAt(this.ax + x, this.az + z), this.az + z);
      m.rotation.y = Math.atan2(-x, -z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      this.posts.push(m);
      this.col.circle(this.ax + x, this.az + z, POST_R, () => !this.gone && this.chains.up[i]);
    });
    this.link = tag(new THREE.InstancedMesh(new THREE.TorusGeometry(0.115, 0.032, 4, 7).scale(1.45, 1, 1).rotateY(Math.PI / 2), this.linkMat, POSTS.length * LINKS), "prop");
    this.link.frustumCulled = false;
    parent.add(this.link);
    this.seal = tag(new THREE.Mesh(onNeck(new THREE.CylinderGeometry(0.03, 0.026, 0.012, 9).rotateX(Math.PI / 2).translate(0, -0.026, 0.116)), this.sealMat), "actor");
    this.seal.visible = false;
    this.inner.collar.add(this.seal);
    void loadModel(BODY).then((t) => this.wear(t.scene), () => {});
    this.draw(0);
  }

  /** Puts the spaniel's skin on the bones boe.ts poses. Until it arrives, or if it never does, he keeps the old one. */
  private wear(scene: THREE.Object3D) {
    if (this.gone) return;
    let skin: THREE.SkinnedMesh | null = null;
    scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skin = o as THREE.SkinnedMesh; });
    const src = skin as THREE.SkinnedMesh | null;
    const { rig, collar } = this.inner;
    if (!src || src.skeleton.bones.some((b) => !rig.bones[b.name])) return;
    for (const b of src.skeleton.bones) {
      rig.bones[b.name].position.copy(b.position);
      rig.rest[b.name].copy(b.position);
    }
    rig.mesh.geometry.dispose();
    rig.mesh.skeleton.dispose();
    rig.mesh.geometry = src.geometry.clone();
    rig.mesh.bind(new THREE.Skeleton(src.skeleton.bones.map((b) => rig.bones[b.name]), src.skeleton.boneInverses.map((m) => m.clone())), src.bindMatrix);
    collar.geometry.dispose();
    collar.geometry = strap();
    this.seal.visible = true;
  }

  // ---------------------------------------------------------- Boss contract

  get def() { return this.inner.def; }
  get phaseNames() { return this.inner.phaseNames; }
  get adds() { return this.inner.adds; }
  get x() { return this.inner.x; }
  set x(v) { this.inner.x = v; }
  get y() { return this.inner.y; }
  set y(v) { this.inner.y = v; }
  get z() { return this.inner.z; }
  set z(v) { this.inner.z = v; }
  get yaw() { return this.inner.yaw; }
  set yaw(v) { this.inner.yaw = v; }
  get hp() { return this.inner.hp; }
  set hp(v) { this.inner.hp = v; }
  get max() { return this.inner.max; }
  set max(v) { this.inner.max = v; }
  get st() { return this.inner.st; }
  get phaseN() { return this.inner.phaseN; }
  set phaseN(v) { this.inner.phaseN = v; }
  get puppet() { return this.inner.puppet; }
  set puppet(v) { this.inner.puppet = v; }
  get active() { return this.inner.active; }
  get fighting() { return this.inner.fighting; }
  startIntro() { this.inner.startIntro(); }
  netHit(...a: Parameters<Boss["netHit"]>) { this.inner.netHit(...a); }
  canTakeHit() { return this.inner.canTakeHit(); }
  parry(t: number) { this.inner.parry(t); }
  setPuppet(on: boolean) { this.inner.setPuppet(on); }
  setMax(max: number) { this.inner.setMax(max); }

  hitFlags(fromX: number, fromZ: number) {
    return this.chains.open(this.st, this.phaseN) ? { behind: true, perched: false, dizzy: true } : this.inner.hitFlags(fromX, fromZ);
  }
  reset() {
    this.inner.reset();
    this.chains.reset();
    this.settle();
  }
  setDead() {
    this.inner.setDead();
    this.chains.fell();
    this.settle();
  }
  snap() {
    return { ...(this.inner.snap() as object), ch: this.chains.snap() };
  }
  applySnap(sn: unknown) {
    this.inner.applySnap(sn);
    for (const i of this.chains.apply((sn as { ch?: unknown } | null)?.ch)) this.shear(i);
  }

  /** The scene agrees with the posts again, with nothing under way. */
  private settle() {
    this.prev = this.st;
    this.whistling = false;
    this.hit.clear();
    this.clearDecals();
    this.draw(0);
  }

  // ---------------------------------------------------------- per frame

  update(dt: number, inArena: boolean) {
    const b = this.inner;
    // he stands with his back to you, listening
    const away = this.whistling ? Math.atan2(this.ax - b.x, this.az - 16 - b.z) : 0;
    b.update(dt, inArena);
    if (this.whistling) {
      if (b.st === "recover") b.yaw += Math.atan2(Math.sin(away - b.yaw), Math.cos(away - b.yaw)) * Math.min(1, dt * 7);
      else this.whistling = false;
    }
    if (b.st !== this.prev) {
      const ev = b.puppet || !b.fighting ? null : this.chains.change(this.prev, b.st, b.x - this.ax, b.z - this.az);
      if (ev?.k === "shear") {
        this.hold(STUN);
        this.shear(ev.post);
      } else if (ev?.k === "loose") {
        this.hold(WHISTLE);
        this.whistling = true;
      } else if (ev?.k === "land") this.hold(ev.t);
      if (this.chains.loose && b.st === "recover" && (this.whistling || (b.puppet && this.prev === "dizzy" && b.t > 1.5))) this.whistle();
      if (b.st === "land" && this.chains.open(b.st, b.phaseN)) this.env.floater("The seal is open!", b.x, 3.9, b.z, "crit");
      if (b.st === "pulse") this.hit.clear();
      this.prev = b.st;
    }
    if (b.st === "pulse" && !b.puppet && b.dur - b.t < 0.3) this.burn();
    this.draw(dt);
  }

  private hold(t: number) {
    this.inner.t = this.inner.dur = t;
  }

  /** The pulse runs out along the chains that still hold him. A roll carries you through it. */
  private burn() {
    const b = this.inner;
    for (const q of this.env.players()) {
      if (q.zone !== b.def.zone || q.dead || this.hit.has(q) || !this.chains.burns(q.x - this.ax, q.z - this.az, b.x - this.ax, b.z - this.az)) continue;
      this.hit.add(q);
      if (q.iframe <= 0) this.env.hurt(q, BURN_DMG, b.x, b.z, { knock: 1.4, unblockable: true, src: "boe" });
    }
  }

  private get sfx() {
    return this.env.heard(this.x, this.z, this.def.zone, 60) ? this.env.audio : SILENT;
  }

  private shear(i: number) {
    const { x, y, z } = this.posts[i].position;
    this.env.dust.burst(26, x, y + 0.9, z, 5, 0x9a7048, 0.9, 0.22, { up: 2.5 });
    this.env.sparks.burst(16, x, y + 1.6, z, 4, 0xffb060, 0.5, 0.14, { up: 2 });
    this.env.flashes.ring(x, y, z, 2.6, 0xffc070, 0.5);
    this.env.floater(this.chains.loose ? "The last chain breaks!" : "The post shears!", x, y + 3.2, z, "crit");
    this.sfx.thud();
    this.sfx.clack();
    this.sfx.hiss(0.35, 900, 0.25, { type: "bandpass", to: 300 });
    if (this.env.heard(x, z, this.def.zone, 40)) this.env.shake(0.5);
    this.ends[i].set(x, y + 0.1, z);
  }

  private whistle() {
    this.sfx.tone(1900, 0.22, "sine", 0.1, { to: 2500 });
    this.sfx.tone(2500, 0.5, "sine", 0.1, { to: 1500, delay: 0.26 });
    this.env.floater("A whistle. He turns to it.", this.x, 3.6, this.z, "info");
  }

  // ---------------------------------------------------------- what you see

  private clearDecals() {
    this.decals.forEach((d, i) => { this.env.decals.release(d); this.decals[i] = null; });
  }

  private draw(dt: number) {
    const b = this.inner, st = b.st, k = 1 - Math.max(0, b.t) / Math.max(0.001, b.dur), up = this.chains.up;
    up.forEach((u, i) => { this.posts[i].geometry = u ? this.geoUp : this.geoDown; });
    const tell = st === "pulsetell", bait = st === "chargetell" && b.fighting;
    this.linkMat.emissiveIntensity = tell ? 0.3 + k * 1.5 : st === "pulse" ? Math.max(0, 1.8 - k * 4) : 0;
    this.sealMat.emissiveIntensity = this.chains.open(st, b.phaseN) ? 1.2 + Math.sin(this.env.time * 9) * 0.5 : this.chains.loose && b.fighting ? 0.25 : 0;
    // the ground: a burning line along each chain, or a pale ring at a post he could be drawn onto
    POSTS.forEach(([px, pz], i) => {
      const x = this.ax + px, z = this.az + pz, len = Math.hypot(b.x - x, b.z - z);
      if (!up[i] || !(tell || bait)) {
        this.env.decals.release(this.decals[i]);
        this.decals[i] = null;
        return;
      }
      const d = (this.decals[i] ??= this.env.decals.get());
      if (tell) d?.show(2, x, this.posts[i].position.y, z, Math.atan2(b.x - x, b.z - z), Math.max(0.5, len), k, { w: BURN_W, color: 0xe8401c });
      else d?.show(0, x, this.posts[i].position.y, z, 0, 1.9, 1, { color: 0x9adbd8, alpha: 0.55 });
    });
    this.hang(dt, st);
  }

  /** Lays the links from his collar to each ring, or the torn end behind him. */
  private hang(dt: number, st: string) {
    const show = st !== "dying" && st !== "dead";
    this.link.visible = show;
    if (!show) return;
    const collar = this.inner.collar.getWorldPosition(A).applyMatrix4(INV.copy(this.parent.matrixWorld).invert());
    let n = 0;
    POSTS.forEach(([px, pz], i) => {
      const post = this.posts[i].position;
      if (this.chains.up[i]) {
        const l = Math.hypot(px, pz);
        B.set(post.x - (px / l) * POST_R, post.y + RING_Y - 0.2, post.z - (pz / l) * POST_R);
      } else {
        const e = this.ends[i], far = e.distanceTo(collar);
        if (far > TAIL * LINK) e.lerp(collar, 1 - (TAIL * LINK) / far);
        e.y += (this.env.groundAt(e.x, e.z) + 0.06 - e.y) * Math.min(1, dt * 8);
        B.copy(e);
      }
      const count = this.chains.up[i] ? LINKS : TAIL, span = collar.distanceTo(B);
      const sag = this.chains.up[i] ? Math.max(0.12, (LINKS * LINK * 1.5 - span) * 0.45) : 0.2;
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        P.lerpVectors(collar, B, t);
        P.y = Math.max(P.y - Math.sin(t * Math.PI) * sag, Math.min(collar.y, post.y + 0.06 + (j % 2) * 0.03));
        DIR.subVectors(B, collar);
        DIR.y -= Math.cos(t * Math.PI) * Math.PI * sag * (P.y > post.y + 0.12 ? 1 : 0);
        Q.setFromUnitVectors(FWD, DIR.normalize()).multiply(j % 2 ? ROLL : FLAT);
        // links close up when he is near and stretch, a little, when he is far
        S.set(1, 1, Math.max(0.75, Math.min(1.7, span / count / 0.27)));
        this.link.setMatrixAt(n++, M.compose(P, Q, S));
      }
    });
    this.link.count = n;
    this.link.instanceMatrix.needsUpdate = true;
  }

  dispose(defer?: DisposeLater) {
    if (this.gone) return;
    this.gone = true;
    this.clearDecals();
    this.env.col.drop("boe-posts");
    for (const m of [...this.posts, this.link, this.seal]) m.parent?.remove(m);
    for (const r of [this.geoUp, this.geoDown, this.postMat, this.link.geometry, this.link, this.linkMat, this.seal.geometry, this.sealMat]) defer ? defer(r) : r.dispose();
    this.inner.dispose(defer);
  }
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), DIR = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), FWD = new THREE.Vector3(0, 0, 1);
const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), INV = new THREE.Matrix4();
const FLAT = new THREE.Quaternion().setFromAxisAngle(FWD, Math.PI / 4), ROLL = new THREE.Quaternion().setFromAxisAngle(FWD, -Math.PI / 4);

export function createChainedBoe(env: BossEnv, parent: THREE.Object3D): Boss {
  return new ChainedBoe(env, parent);
}
