import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DisposeLater } from "./dispose";

/**
 * Instanced background people. One InstancedMesh per costume; each is a ~600-triangle human (7.5 heads tall,
 * rounded limbs, no chibi proportions) whose idle and walk cycles are baked once into a float texture and played
 * on the GPU, so a crowd of forty is three to five draw calls and no per-person skinning or mixer.
 *
 * The body is built from primitives in this file (no third-party asset, no texture). It is for people seen beyond
 * a few metres; anyone you can talk to is a full KayKit body (engine/npcdress.ts).
 */

export type Costume = {
  skin: number;
  hair: number;
  top: number;
  bottom: number;
  boots: number;
  /** "tunic": trousers and a belted tunic; "dress": a long skirt; "cloak": a hooded cloak, hunched */
  cut: "tunic" | "dress" | "cloak";
  /** a hat: straw brim, or none */
  hat?: "straw" | "cap";
  height: number;
};

/** 12 frames of idle, then 12 of walk, as rows of the texture */
export const FRAMES = 12;
export const ROWS = FRAMES * 2;

type Part = { geo: THREE.BufferGeometry; pivot: THREE.Vector3; kind: "static" | "legL" | "legR" | "armL" | "armR" | "head" | "torso" };

function tint(geo: THREE.BufferGeometry, color: number) {
  // indexed on purpose: the baked frames hold one column per unique vertex, and a float texture is at most 4096 wide
  const g = geo;
  g.deleteAttribute("uv");
  const c = new THREE.Color(color).convertSRGBToLinear();
  const n = g.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** a tapered limb segment from `a` down to `b` */
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, color: number, sides = 7) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(ra, rb, len, sides, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return tint(g, color);
}

function ball(c: THREE.Vector3, r: THREE.Vector3, color: number, ws = 9, hs = 7) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  g.applyMatrix4(new THREE.Matrix4().compose(c, new THREE.Quaternion(), r));
  return tint(g, color);
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The parts of one costume at 1.75 m, in metres, facing +z, feet on y = 0. */
function parts(c: Costume): Part[] {
  const out: Part[] = [];
  const add = (geo: THREE.BufferGeometry, kind: Part["kind"], pivot = V(0, 0, 0)) => out.push({ geo, pivot, kind });
  const hipY = 0.93, shY = 1.44, sx = 0.2, hx = 0.092;
  // legs: thigh and shin, boots over the foot
  for (const [s, kind] of [[-1, "legL"], [1, "legR"]] as const) {
    const hip = V(s * hx, hipY, 0);
    const knee = V(s * hx * 0.95, 0.5, 0.012);
    const ankle = V(s * hx * 0.9, 0.09, 0);
    if (c.cut !== "dress") {
      add(limb(hip, knee, 0.074, 0.058, c.bottom), kind, hip);
      add(limb(knee, ankle, 0.056, 0.042, c.bottom), kind, hip);
    } else {
      add(limb(hip, knee, 0.066, 0.05, c.skin), kind, hip);
      add(limb(knee, ankle, 0.05, 0.04, c.skin), kind, hip);
    }
    const boot = new THREE.BoxGeometry(0.085, 0.085, 0.2);
    boot.applyMatrix4(new THREE.Matrix4().makeTranslation(s * hx * 0.9, 0.043, 0.04));
    add(tint(boot, c.boots), kind, hip);
  }
  // torso: a tapered body from hip to shoulder, shirt over it, a belt at the waist
  const lean = c.cut === "cloak" ? 0.12 : 0;
  const body = new THREE.CylinderGeometry(0.172, 0.138, 0.56, 9, 1);
  body.scale(1.12, 1, 0.74);
  body.applyMatrix4(new THREE.Matrix4().compose(V(0, 1.17, lean * 0.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, 0, 0)), V(1, 1, 1)));
  add(tint(body, c.top), "torso");
  const belt = new THREE.CylinderGeometry(0.15, 0.15, 0.05, 9, 1);
  belt.scale(1.1, 1, 0.76);
  belt.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0.96, 0));
  add(tint(belt, c.cut === "dress" ? c.bottom : c.boots), "torso");
  // arms: sleeve then hand
  for (const [s, kind] of [[-1, "armL"], [1, "armR"]] as const) {
    const sh = V(s * sx, shY, 0);
    const el = V(s * (sx + 0.025), 1.14, 0.015);
    const wr = V(s * (sx + 0.03), 0.9, 0.05);
    add(limb(sh, el, 0.052, 0.042, c.top, 6), kind, sh);
    add(limb(el, wr, 0.042, 0.032, c.top, 6), kind, sh);
    add(ball(V(s * (sx + 0.032), 0.85, 0.06), V(0.032, 0.05, 0.026), c.skin, 6, 5), kind, sh);
  }
  // skirt or cloak skirt: a flared cone over the legs
  if (c.cut === "dress") {
    const sk = new THREE.CylinderGeometry(0.15, 0.3, 0.84, 11, 1, true);
    sk.scale(1, 1, 0.9);
    sk.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0.56, 0));
    add(tint(sk, c.bottom), "static");
  } else if (c.cut === "cloak") {
    const sk = new THREE.CylinderGeometry(0.19, 0.34, 1.0, 11, 1, true);
    sk.scale(1, 1, 0.9);
    sk.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0.78, -0.03));
    add(tint(sk, c.top), "static");
  }
  // neck and head: a head 0.23 m tall on a 1.75 m body is 7.5 heads
  const headY = shY + 0.165 + lean * 0.12;
  add(limb(V(0, shY + 0.03, 0.01), V(0, headY - 0.07, 0.02), 0.05, 0.045, c.skin, 6), "head", V(0, shY, 0));
  add(ball(V(0, headY, 0.02 + lean * 0.14), V(0.088, 0.115, 0.1), c.skin, 10, 8), "head", V(0, shY, 0));
  add(ball(V(0, headY + 0.03, -0.005 + lean * 0.14), V(0.093, 0.1, 0.105), c.hair, 10, 7), "head", V(0, shY, 0));
  if (c.cut === "cloak") add(ball(V(0, headY + 0.01, -0.02 + lean * 0.14), V(0.125, 0.15, 0.14), c.top, 10, 8), "head", V(0, shY, 0));
  if (c.hat === "straw") {
    const brim = new THREE.CylinderGeometry(0.2, 0.2, 0.012, 14, 1);
    brim.applyMatrix4(new THREE.Matrix4().makeTranslation(0, headY + 0.085, 0.02));
    add(tint(brim, 0xb89c5a), "head", V(0, shY, 0));
    const crown = new THREE.CylinderGeometry(0.075, 0.095, 0.075, 10, 1);
    crown.applyMatrix4(new THREE.Matrix4().makeTranslation(0, headY + 0.125, 0.02));
    add(tint(crown, 0xa98a4c), "head", V(0, shY, 0));
  } else if (c.hat === "cap") {
    add(ball(V(0, headY + 0.07, 0), V(0.1, 0.05, 0.112), c.top, 10, 5), "head", V(0, shY, 0));
  }
  return out;
}

function rotAbout(p: THREE.Vector3, pivot: THREE.Vector3, ax: number, ay: number, az: number) {
  const e = new THREE.Euler(ax, ay, az);
  p.sub(pivot).applyEuler(e).add(pivot);
}

export type Baked = {
  /** rest geometry: position, normal, color, indexed */
  geometry: THREE.BufferGeometry;
  /** RGBA32F, one column per vertex and one row per frame */
  vat: THREE.DataTexture;
  triangles: number;
};

/** Build one costume's body and bake its idle and walk frames. */
export function bakeCostume(c: Costume): Baked {
  const ps = parts(c);
  const k = c.height / 1.75;
  // positions of the merged geometry are in part order; frames are computed per part, in the same order
  const geos = ps.map((p) => p.geo);
  const merged = mergeGeometries(geos, false)!;
  const pos = merged.getAttribute("position") as THREE.BufferAttribute;
  const n = pos.count;
  if (n > 4096) throw new Error(`crowd body has ${n} vertices; the baked frames take at most 4096`);
  const data = new Float32Array(n * ROWS * 4);
  const tmp = new THREE.Vector3();
  const stride = c.cut === "cloak" ? 0.7 : 1;
  for (let row = 0; row < ROWS; row++) {
    const walk = row >= FRAMES;
    const ph = ((row % FRAMES) / FRAMES) * Math.PI * 2;
    // walk: opposite legs and arms swing; the body rises twice a cycle. idle: a slow breath and weight shift
    const leg = walk ? Math.sin(ph) * 0.5 * stride : 0;
    const arm = walk ? Math.sin(ph) * 0.38 * stride : Math.sin(ph) * 0.02;
    const bob = walk ? Math.abs(Math.cos(ph)) * 0.022 : Math.sin(ph) * 0.004;
    const sway = walk ? Math.sin(ph) * 0.03 : Math.sin(ph) * 0.012;
    const yaw = walk ? Math.sin(ph) * 0.06 : 0;
    let i = 0;
    for (const p of ps) {
      const cnt = p.geo.getAttribute("position").count;
      for (let j = 0; j < cnt; j++, i++) {
        tmp.fromBufferAttribute(pos, i);
        switch (p.kind) {
          case "legL": rotAbout(tmp, p.pivot, -leg, 0, 0); break;
          case "legR": rotAbout(tmp, p.pivot, leg, 0, 0); break;
          case "armL": rotAbout(tmp, p.pivot, arm, 0, 0.04); break;
          case "armR": rotAbout(tmp, p.pivot, -arm, 0, -0.04); break;
          case "torso": rotAbout(tmp, V(0, 0.93, 0), 0, yaw, sway * 0.5); break;
          case "head": rotAbout(tmp, p.pivot, 0, -yaw * 0.6, 0); break;
        }
        tmp.y += bob;
        tmp.multiplyScalar(k);
        const o = (row * n + i) * 4;
        data[o] = tmp.x;
        data[o + 1] = tmp.y;
        data[o + 2] = tmp.z;
        data[o + 3] = 1;
      }
    }
  }
  const rest = merged.clone();
  rest.scale(k, k, k);
  const tex = new THREE.DataTexture(data, n, ROWS, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  for (const g of geos) g.dispose();
  merged.dispose();
  return { geometry: rest, vat: tex, triangles: (merged.index ? merged.index.count : n) / 3 };
}

/** GLSL for one costume's instanced mesh: per-instance phase, clip and speed pick two baked frames and blend. */
function patch(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }, uniforms: Record<string, THREE.IUniform>) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\nattribute vec3 aAnim;\nuniform highp sampler2D uVat;\nuniform float uTime;`)
    .replace(
      "#include <begin_vertex>",
      `float cyc = fract(uTime * aAnim.z + aAnim.x) * ${FRAMES}.0;
      int f0 = int(floor(cyc));
      int f1 = (f0 + 1) % ${FRAMES};
      int rowBase = int(aAnim.y);
      vec3 p0 = texelFetch(uVat, ivec2(gl_VertexID, rowBase + f0), 0).xyz;
      vec3 p1 = texelFetch(uVat, ivec2(gl_VertexID, rowBase + f1), 0).xyz;
      vec3 transformed = mix(p0, p1, cyc - floor(cyc));`
    );
}

export type Person = { x: number; z: number; y: number; yaw: number; scale: number; walking: boolean; phase: number; show: boolean; shade: THREE.Color };

/** One costume's instanced mesh and the buffers its people write each frame. */
export class CrowdBatch {
  readonly mesh: THREE.InstancedMesh;
  private anim: THREE.InstancedBufferAttribute;
  private uniforms: Record<string, THREE.IUniform>;
  private baked: Baked;
  private mat: THREE.MeshStandardMaterial;
  private depth: THREE.MeshDepthMaterial | null = null;
  private m = new THREE.Matrix4();
  private at = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private lastWalk: Uint8Array;
  private lastSpeed: Float32Array;
  private dirtyAnim = false;
  /** Low: the people showing this frame, so the batch is skipped when all of them are out of view */
  private shown = new THREE.Box3();

  readonly count: number;

  constructor(costume: Costume, count: number, shadows: boolean) {
    this.count = count;
    this.baked = bakeCostume(costume);
    this.uniforms = { uVat: { value: this.baked.vat }, uTime: { value: 0 } };
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
    this.mat.onBeforeCompile = (s) => patch(s, this.uniforms);
    this.mat.customProgramCacheKey = () => "crowd-vat";
    this.mesh = new THREE.InstancedMesh(this.baked.geometry, this.mat, count);
    this.mesh.name = "crowd";
    this.mesh.frustumCulled = !shadows;
    this.mesh.boundingSphere = new THREE.Sphere();
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.anim.setUsage(THREE.DynamicDrawUsage);
    this.baked.geometry.setAttribute("aAnim", this.anim);
    this.lastWalk = new Uint8Array(count).fill(255);
    this.lastSpeed = new Float32Array(count).fill(NaN);
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = false;
    if (shadows) {
      this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      this.depth.onBeforeCompile = (s) => patch(s, this.uniforms);
      this.depth.customProgramCacheKey = () => "crowd-vat-depth";
      this.mesh.customDepthMaterial = this.depth;
    }
    this.mesh.count = 0;
  }

  /** write person `i` (0-based within this batch); `used` is how many are live */
  set(i: number, p: Person, walkSpeed: number) {
    const s = p.show ? p.scale : 0;
    this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw);
    this.m.compose(new THREE.Vector3(p.x, p.y, p.z), this.q, new THREE.Vector3(s, s, s));
    this.mesh.setMatrixAt(i, this.m);
    if (p.show) this.shown.expandByPoint(this.at.set(p.x, p.y + 1, p.z));
    this.mesh.setColorAt(i, p.shade);
    const w = p.walking ? 1 : 0;
    // rewrite on pace change too: members move at their own speed (and faster
    // stepping aside), and a fixed cycle rate makes their feet slide
    if (this.lastWalk[i] !== w || (w && this.lastSpeed[i] !== walkSpeed)) {
      this.lastWalk[i] = w;
      this.lastSpeed[i] = walkSpeed;
      this.anim.setXYZ(i, p.phase, w ? FRAMES : 0, w ? walkSpeed : 0.22);
      this.dirtyAnim = true;
    }
  }

  flush(time: number, used: number) {
    this.uniforms.uTime.value = time;
    this.mesh.count = used;
    this.shown.getBoundingSphere(this.mesh.boundingSphere!);
    this.mesh.boundingSphere!.radius += 2.5; // room for the bodies themselves
    this.shown.makeEmpty();
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.dirtyAnim) this.anim.needsUpdate = true;
    this.dirtyAnim = false;
  }

  get triangles() {
    return this.baked.triangles;
  }

  dispose(defer?: DisposeLater) {
    const dispose = (r: { dispose: () => void }) => (defer ? defer(r) : r.dispose());
    this.mesh.parent?.remove(this.mesh);
    dispose(this.baked.geometry);
    dispose(this.baked.vat);
    dispose(this.mat);
    if (this.depth) dispose(this.depth);
    dispose(this.mesh);
  }
}
