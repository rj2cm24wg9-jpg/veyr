import * as THREE from "three";
import { loadModel } from "../../engine/models.ts";
import { tag } from "../../engine/tag.ts";

/**
 * How Bram's leap slam is told: the shrine's bell hangs from his maul and swings as he winds up, and a painted ring lies
 * where he will come down. While it is hollow it is still following you. At the second stroke of the bell it stays where it
 * is and turns solid: then the red fills to its rim, he lands as it gets there, and past the gap, from the pale line on,
 * nothing reaches you. Everything here follows from his state and its clock, which every client has, so a friend sees the same.
 */

/** the circle he lands on, and the pale line outside it: stand on or beyond this */
export const TOLL = { r: 2.8, safe: 3.1, out: 3.75 } as const;
/** wind-up, how long before its end the ring stops following, and his time in the air */
export const LEAP = { tell: 1.3, lock: 0.7, air: 0.45 } as const;
const WHOLE = LEAP.tell + LEAP.air;
/** 0..1 through the whole warning: 1 is the landing. `left` is what remains of the wind-up, or of the flight. */
export const tolled = (flying: boolean, left: number) => Math.max(0, Math.min(1, 1 - (Math.max(0, left) + (flying ? 0 : LEAP.air)) / WHOLE));
export const FIXED = tolled(false, LEAP.lock);

/** The bell's lean, forward positive: each swing wider than the last, thrown back in the air, and ringing out after. */
export function lean(at: number, since: number) {
  if (since >= 0) return Math.cos(since * 8) * 1.1 * Math.exp(-since * 1.5);
  if (at <= 0) return 0;
  const s = at * WHOLE;
  return s > LEAP.tell ? -1.15 : (0.35 + 0.75 * at) * Math.sin((s / 0.6) * Math.PI * 2);
}

const KIT = "/models/shared_shift_landing_a.glb"; // the cage landing's own bell: Blender, scripts/shift-approach/make_shift_landing.py
const SIZE = 1.5, LONG = 0.49 * SIZE;

const vert = /* glsl */ `
  varying vec2 vP;
  void main() { vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */ `
  uniform float uAt, uFixed, uTime;
  varying vec2 vP;
  float n2(vec2 p) { return sin(p.x * 3.1 + sin(p.y * 2.3)) * sin(p.y * 3.7 + sin(p.x * 1.9)); }
  void main() {
    float r = length(vP), a = atan(vP.y, vP.x);
    float brush = n2(vP * 2.2) * 0.5 + n2(vP * 6.0 + 3.0) * 0.25;        // the drag of a dry brush
    float R = ${TOLL.r.toFixed(2)}, hit = step(r, R);
    float rim = smoothstep(R - 0.34 + brush * 0.1, R - 0.2 + brush * 0.1, r) * hit;
    float broken = step(0.0, sin(a * 11.0 + uTime * 2.0));                // following: a turning, broken line
    float fill = smoothstep(uAt * R + 0.06, uAt * R - 0.06, r + brush * 0.12 * (1.0 - uAt)) * hit;
    float front = exp(-pow((r - uAt * R) * 6.0, 2.0)) * hit;
    vec3 red = mix(vec3(0.42, 0.022, 0.014), vec3(0.86, 0.2, 0.03), clamp(front + rim * 0.35, 0.0, 1.0));
    float danger = mix(rim * broken * 0.8 + hit * 0.1, rim * 0.95 + hit * 0.2 + fill * (0.42 + brush * 0.12) + front * 0.35, uFixed);
    // the safe side of the gap: one calm line of bone, worn away outward
    float w = (r - ${TOLL.safe.toFixed(2)}) / ${(TOLL.out - TOLL.safe).toFixed(2)};
    float line = smoothstep(-0.06, 0.04, w) * smoothstep(0.34, 0.2, w + brush * 0.12);
    float worn = step(0.0, w) * (1.0 - w) * smoothstep(-0.1, 0.5, brush) * 0.4;
    float safe = step(R, r) * max(line, worn) * mix(0.3, 0.85, uFixed);
    float al = clamp(max(danger, safe), 0.0, 0.9) * (0.86 + 0.14 * n2(vP * 14.0));
    if (al < 0.02) discard;
    gl_FragColor = vec4(mix(red, vec3(0.68, 0.6, 0.46), step(R, r)), al);
    #include <colorspace_fragment>
  }`;

/** The charge: how far he runs and how wide he strikes, the pale lines past the gap; wind-up, how long before its end the lane stops turning, and the run. */
export const RUN = { long: 11, wide: 1.6, safe: 1.85, out: 2.25, tell: 1.25, lock: 0.65, time: 0.5 } as const;
const REACH = RUN.long + RUN.wide;

const laneFrag = /* glsl */ `
  uniform float uAt, uFixed, uTime;
  varying vec2 vP;
  float n2(vec2 p) { return sin(p.x * 3.1 + sin(p.y * 2.3)) * sin(p.y * 3.7 + sin(p.x * 1.9)); }
  void main() {
    float r = abs(vP.x), y = vP.y, W = ${RUN.wide.toFixed(2)}, L = ${REACH.toFixed(2)};
    float brush = n2(vP * 2.2) * 0.5 + n2(vP * 6.0 + 3.0) * 0.25;
    float hit = step(r, W) * step(y, L);
    float rim = max(smoothstep(W - 0.34 + brush * 0.1, W - 0.2 + brush * 0.1, r), smoothstep(L - 0.34 + brush * 0.1, L - 0.2 + brush * 0.1, y)) * hit;
    float broken = step(0.0, sin(y * 4.0 - uTime * 5.0));                 // following: a broken line, running the way he will
    float fill = smoothstep(uAt * L + 0.08, uAt * L - 0.08, y + brush * 0.2 * (1.0 - uAt)) * hit;
    float front = exp(-pow((y - uAt * L) * 3.0, 2.0)) * hit;
    vec3 red = mix(vec3(0.42, 0.022, 0.014), vec3(0.86, 0.2, 0.03), clamp(front + rim * 0.35, 0.0, 1.0));
    float danger = mix(rim * broken * 0.8 + hit * 0.1, rim * 0.95 + hit * 0.2 + fill * (0.42 + brush * 0.12) + front * 0.35, uFixed);
    float w = (r - ${RUN.safe.toFixed(2)}) / ${(RUN.out - RUN.safe).toFixed(2)};
    float line = smoothstep(-0.08, 0.05, w) * smoothstep(0.5, 0.3, w + brush * 0.12);
    float worn = step(0.0, w) * (1.0 - w) * smoothstep(-0.1, 0.5, brush) * 0.4;
    float safe = step(W, r) * max(line, worn) * mix(0.3, 0.85, uFixed) * smoothstep(L, L - 1.0, y);
    float al = clamp(max(danger, safe), 0.0, 0.9) * (0.86 + 0.14 * n2(vP * 14.0)) * smoothstep(0.0, 0.9, y);
    if (al < 0.02) discard;
    gl_FragColor = vec4(mix(red, vec3(0.68, 0.6, 0.46), step(W, r)), al);
    #include <colorspace_fragment>
  }`;

/** Where his charge will run, from his feet; laid over the ground as the ring is. */
export class BramLane {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private flat: Float32Array;
  private laid = { x: NaN, z: NaN, yaw: NaN };
  constructor(parent: THREE.Object3D) {
    const g = new THREE.PlaneGeometry(RUN.out * 2, REACH, 4, 14);
    g.rotateX(Math.PI / 2).translate(0, 0, REACH / 2); // along +Z, the way he faces
    const p = g.getAttribute("position"), uv = g.getAttribute("uv");
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    this.flat = (p.array as Float32Array).slice();
    this.mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uAt: { value: 0 }, uFixed: { value: 0 }, uTime: { value: 0 } }, vertexShader: vert, fragmentShader: laneFrag,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4,
    })), "fx");
    this.mesh.name = "bram-lane";
    this.mesh.renderOrder = 4;
    this.mesh.visible = this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  /** `left`: what remains of the wind-up. */
  show(x: number, z: number, yaw: number, ground: (x: number, z: number) => number, left: number, time: number) {
    const u = this.mesh.material.uniforms;
    u.uAt.value = Math.max(0, Math.min(1, 1 - left / RUN.tell));
    u.uFixed.value = left <= RUN.lock ? 1 : 0;
    u.uTime.value = time;
    this.mesh.visible = true;
    if (Math.hypot(x - this.laid.x, z - this.laid.z) < 0.02 && Math.abs(yaw - this.laid.yaw) < 0.002) return;
    this.laid = { x, z, yaw };
    const p = this.mesh.geometry.getAttribute("position"), y = ground(x, z), s = Math.sin(yaw), c = Math.cos(yaw);
    for (let i = 0; i < p.count; i++) {
      const lx = this.flat[i * 3], lz = this.flat[i * 3 + 2];
      p.setY(i, ground(x + lx * c + lz * s, z - lx * s + lz * c) - y + 0.12);
    }
    p.needsUpdate = true;
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.y = yaw;
  }
  hide() {
    this.mesh.visible = false;
    this.laid.x = NaN;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export class BramToll {
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private bell: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> | null = null;
  private tip = new THREE.Vector3();
  private at = new THREE.Vector3();
  private laid = { x: NaN, z: NaN };
  private gone = false;
  /** seconds since he landed; none yet */
  private since = -1;
  private parent: THREE.Object3D;
  private maul: THREE.Object3D;

  /** `maul`: what his hand holds; the bell hangs from the far end of it, always straight down from there. */
  constructor(parent: THREE.Object3D, maul: THREE.Object3D) {
    this.parent = parent;
    this.maul = maul;
    // (in the hand's own terms: he is already standing in the world)
    let top = 0;
    for (const c of maul.children[0]?.children ?? []) {
      const geo = (c as THREE.Mesh).geometry;
      if (!geo) continue;
      geo.computeBoundingBox();
      top = Math.max(top, geo.boundingBox!.max.y);
    }
    this.tip.set(0, top * 0.94, 0);
    const g = new THREE.RingGeometry(0.001, TOLL.out, 32, 4);
    g.rotateX(-Math.PI / 2);
    const p = g.getAttribute("position"), uv = g.getAttribute("uv");
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    this.ring = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uAt: { value: 0 }, uFixed: { value: 0 }, uTime: { value: 0 } }, vertexShader: vert, fragmentShader: frag,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    })), "fx");
    this.ring.name = "bram-toll-ring";
    this.ring.renderOrder = 4;
    this.ring.visible = this.ring.frustumCulled = false;
    parent.add(this.ring);
    void loadModel(KIT).then(({ scene }) => {
      const from = scene.getObjectByName("bell") as THREE.Mesh | undefined;
      if (this.gone || !from?.geometry) return;
      this.bell = tag(new THREE.Mesh(from.geometry, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xc07a28, emissiveIntensity: 0 })), "prop");
      this.bell.name = "bram-toll-bell";
      this.bell.scale.setScalar(SIZE);
      this.bell.rotation.order = "YXZ";
      this.bell.visible = false;
      parent.add(this.bell);
    }, () => {}); // without it the ring and the strokes of the bell still tell it
  }

  /** The ring, laid over the ground under it. `at`: tolled(). */
  show(x: number, z: number, ground: (x: number, z: number) => number, at: number, time: number) {
    const u = this.ring.material.uniforms;
    u.uAt.value = at;
    u.uFixed.value = at >= FIXED ? 1 : 0;
    u.uTime.value = time;
    this.ring.visible = true;
    if (Math.hypot(x - this.laid.x, z - this.laid.z) < 0.02) return;
    this.laid = { x, z };
    const p = this.ring.geometry.getAttribute("position"), y = ground(x, z);
    for (let i = 0; i < p.count; i++) p.setY(i, ground(x + p.getX(i), z + p.getZ(i)) - y + 0.12);
    p.needsUpdate = true;
    this.ring.position.set(x, y, z);
  }
  hide() {
    this.ring.visible = false;
    this.laid.x = NaN;
  }
  land() {
    this.since = 0;
  }

  /** After his pose. `at` 0 when no slam is coming; `sway` is his own stride. */
  hang(dt: number, near: boolean, yaw: number, floor: number, at: number, sway: number) {
    if (this.since >= 0 && (this.since += dt) > 4) this.since = -1;
    if (at > 0) this.since = -1;
    const b = this.bell;
    if (!b) return;
    b.visible = near;
    if (!near) return;
    this.maul.updateWorldMatrix(true, false);
    this.at.copy(this.tip).applyMatrix4(this.maul.matrixWorld);
    this.parent.worldToLocal(this.at);
    // when the maul is down the ground takes the bell's weight, and it lies over
    const lies = Math.acos(Math.max(0, Math.min(1, (this.at.y - floor - 0.12) / LONG)));
    b.position.copy(this.at);
    b.position.y = Math.max(this.at.y, floor + 0.2);
    b.rotation.set(-Math.max(lies, 0) || -(lean(at, this.since) + sway), yaw, 0);
    b.material.emissiveIntensity = at > 0 ? 0.12 + 0.5 * at : this.since >= 0 ? 0.5 * Math.exp(-this.since * 3) : 0;
  }

  dispose() {
    this.gone = true;
    this.parent.remove(this.ring);
    this.ring.geometry.dispose();
    this.ring.material.dispose();
    if (!this.bell) return;
    this.parent.remove(this.bell); // its shape is the kit's, and stays with it
    this.bell.material.dispose();
    this.bell = null;
  }
}
