import * as THREE from "three";
import { YardBatch } from "../engine/yardAnimals.ts";
import type { DisposeLater } from "../engine/dispose";
import { HENS, STARTLE_SPEED, YARD, Yard, type Pt, type Threat } from "./yard.ts";

/** how far off the yard is drawn, and how near somebody has to be before their pace is worth measuring */
const DRAW = { low: 45, medium: 60, high: 75 } as const;
const NEAR = 14;
const LOOK_EVERY = 0.1;

/** Puts play/yard.ts into Hearthfen: feeds it the sun, the clock and whoever is running about, and draws the result. */
export class YardView {
  private yard = new Yard();
  private hens: YardBatch;
  private cat: YardBatch;
  private sunLight: THREE.DirectionalLight | null = null;
  private sun = { x: 0.3, y: 0.9, z: -0.3 };
  private you: Pt | null = null;
  private yourPace = 0;
  private others: Threat[] = [];
  private seen = new WeakMap<THREE.Object3D, Pt & { t: number }>();
  private t = 0;
  private lookIn = 0;
  private far: number;
  private root: THREE.Object3D;

  constructor(root: THREE.Object3D, tier: keyof typeof DRAW, groundAt: (x: number, z: number) => number) {
    this.root = root;
    this.far = DRAW[tier];
    const y = groundAt(YARD.x, YARD.z);
    this.hens = new YardBatch(root, "hen", HENS, new THREE.Sphere(new THREE.Vector3(YARD.x, y, YARD.z), YARD.flee + 3), tier !== "low");
    this.cat = new YardBatch(root, "cat", 1, new THREE.Sphere(new THREE.Vector3(-9.5, y, 0), 12), tier !== "low");
  }

  update(dt: number, night: boolean, inZone: boolean, groundAt: (x: number, z: number) => number, resolve: (x: number, z: number) => Pt, player: Pt, cam: Pt) {
    const show = inZone && Math.hypot(cam.x - YARD.x, cam.z - YARD.z) < this.far;
    if (!show) {
      this.yard.sleep();
      this.you = null;
      if (this.hens.mesh) this.hens.mesh.visible = false;
      if (this.cat.mesh) this.cat.mesh.visible = false;
      return;
    }
    this.t += dt;
    this.findSun();
    this.watch(dt, player);
    this.yard.follow(Date.now() / 1000, night, this.sun, [{ x: player.x, z: player.z, speed: this.yourPace }, ...this.others], resolve);
    this.hens.set(dt, this.yard.hens, true, groundAt);
    this.cat.set(dt, [this.yard.cat], true, groundAt);
    const debug = (globalThis as { __veyr?: Record<string, unknown> }).__veyr;
    if (debug && !debug.yard) debug.yard = () => ({
      hens: this.yard.hens.map((h) => ({ ...h })), cat: { ...this.yard.cat }, sun: { ...this.sun }, threats: this.others.length,
      drawn: [this.hens, this.cat].filter((b) => b.mesh?.visible).length, triangles: this.hens.triangles * HENS + this.cat.triangles,
    });
  }

  private findSun() {
    if (!this.sunLight) {
      let top = this.root;
      while (top.parent) top = top.parent;
      this.sunLight = (top.children.find((o) => (o as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight) ?? null;
      if (!this.sunLight) return;
    }
    const a = this.sunLight.position, b = this.sunLight.target.position, d = a.distanceTo(b) || 1;
    this.sun = { x: (a.x - b.x) / d, y: (a.y - b.y) / d, z: (a.z - b.z) / d };
  }

  /**
   * Pace of the player, and of anybody else running near the yard. Other players, their dogs and a bolting deer all
   * stand directly under the zone root, so their movement is read from there; a jump of a teleport is not a run.
   */
  private watch(dt: number, player: Pt) {
    if (dt <= 0) return;
    const pace = this.you ? Math.hypot(player.x - this.you.x, player.z - this.you.z) / dt : 0;
    this.yourPace = pace > 25 ? 0 : this.yourPace + (pace - this.yourPace) * Math.min(1, dt * 10);
    this.you = { x: player.x, z: player.z };
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = LOOK_EVERY;
    this.others.length = 0;
    for (const o of this.root.children) {
      if ((o as THREE.Mesh).isMesh || !o.visible) continue;
      const { x, z } = o.position;
      if (Math.hypot(x - YARD.x, z - YARD.z) > NEAR) continue;
      const was = this.seen.get(o);
      this.seen.set(o, { x, z, t: this.t });
      if (!was || this.t - was.t > 0.5) continue;
      const speed = Math.hypot(x - was.x, z - was.z) / Math.max(1e-3, this.t - was.t);
      if (speed >= STARTLE_SPEED && speed < 25) this.others.push({ x, z, speed });
    }
  }

  dispose(defer?: DisposeLater) {
    this.hens.dispose(defer);
    this.cat.dispose(defer);
    const debug = (globalThis as { __veyr?: Record<string, unknown> }).__veyr;
    if (debug) delete debug.yard;
  }
}
