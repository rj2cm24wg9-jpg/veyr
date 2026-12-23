import * as THREE from "three";
import { tag } from "./tag.ts";
import { StrikeScars } from "./scars.ts";

/**
 * Ground telegraphs, swing arcs, shockwaves and beams. A tell is a pose, a shape and a sound
 * together (art bible §20): these are the shape.
 */

export type Shape = 0 | 1 | 2; // ring, cone, line

const decalVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// BODY-01: `s` is how far into the shape a pixel is, along the way it fills; `rim` is its distance (m-ish) from the edge.
// The shape itself is unchanged: systems/combat/body.ts judges blows by the same bounds. A dark bed keeps the mark
// readable on pale stone and in grass, a bright front runs outward and meets the rim as the blow lands, and a mark
// that is landing (uHot) burns.
const decalFrag = /* glsl */ `
  uniform float uP; uniform float uA; uniform vec3 uC; uniform int uShape; uniform float uHalf; uniform float uTime; uniform float uHot;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float inside; float edge; float s;
    if (uShape == 0) {
      s = length(p);
      inside = step(s, 1.0);
      edge = smoothstep(0.88, 0.97, s);
    } else if (uShape == 1) {
      s = length(p);
      float ang = abs(atan(p.x, p.y));
      inside = step(s, 1.0) * step(ang, uHalf);
      edge = max(smoothstep(0.88, 0.97, s), smoothstep(uHalf - 0.09 / max(s, 0.25), uHalf, ang));
    } else {
      s = vUv.y;
      inside = step(abs(p.x), 1.0);
      edge = max(smoothstep(0.8, 0.95, abs(p.x)), smoothstep(0.965, 0.99, s));
    }
    if (inside < 0.5) discard;
    float fill = step(s, uP);
    float front = fill * smoothstep(uP - 0.16, uP, s) * (1.0 - uHot);
    float late = smoothstep(0.7, 1.0, uP) * (1.0 - uHot);
    float pulse = 1.0 - 0.3 * late * (0.5 + 0.5 * sin(uTime * 26.0));
    float a = 0.18 + fill * (0.17 + 0.1 * late) + front * 0.3 + edge * 0.62 * pulse + uHot * 0.12;
    vec3 col = mix(uC * 0.32, uC, clamp(fill * 0.75 + edge + uHot, 0.0, 1.0));
    col = mix(col, vec3(1.0, 0.13, 0.03), uHot * 0.7); // ember inside, bone-white rim
    col = mix(col, vec3(1.0, 0.86, 0.62), clamp(front * 0.5 + edge * 0.25 * late + uHot * edge * 0.95, 0.0, 0.95));
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.92) * uA);
    #include <colorspace_fragment>
  }`;

export class Decal {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  busy = false;
  constructor(time: { value: number }) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uP: { value: 0 }, uA: { value: 1 }, uC: { value: new THREE.Color(0xd96a3a) }, uShape: { value: 0 }, uHalf: { value: 0.6 }, uHot: { value: 0 }, uTime: time },
      vertexShader: decalVert,
      fragmentShader: decalFrag,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    g.rotateY(Math.PI); // laid flat, its far end faces -Z; whoever casts it faces +Z
    this.mesh = tag(new THREE.Mesh(g, this.mat), "fx");
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }
  /** Ring: radius r. Cone: radius r, half-angle. Line: half-width w, length r (from origin forward). */
  show(shape: Shape, x: number, y: number, z: number, yaw: number, r: number, progress: number, opts: { half?: number; w?: number; color?: number; alpha?: number; hot?: number } = {}) {
    this.mesh.visible = true;
    this.mat.uniforms.uShape.value = shape;
    this.mat.uniforms.uP.value = progress;
    this.mat.uniforms.uA.value = opts.alpha ?? 1;
    this.mat.uniforms.uHot.value = opts.hot ?? 0;
    this.mat.uniforms.uHalf.value = opts.half ?? 0.6;
    this.mat.uniforms.uC.value.setHex(opts.color ?? 0xd96a3a);
    this.mesh.rotation.set(0, yaw, 0);
    if (shape === 2) {
      const w = opts.w ?? 0.8;
      this.mesh.scale.set(w, 1, r / 2);
      this.mesh.position.set(x + Math.sin(yaw) * r / 2, y + 0.12, z + Math.cos(yaw) * r / 2);
    } else {
      this.mesh.scale.set(r, 1, r);
      this.mesh.position.set(x, y + 0.12, z);
    }
  }
  hide() {
    this.mesh.visible = false;
  }
}

export class DecalPool {
  private all: Decal[] = [];
  private parent: THREE.Object3D;
  private time: { value: number };
  /** BODY-02: the ground the marked blows have broken */
  readonly scars: StrikeScars;
  constructor(parent: THREE.Object3D, time: { value: number }) {
    this.parent = parent;
    this.time = time;
    this.scars = new StrikeScars(parent, time);
  }
  get() {
    let d = this.all.find((x) => !x.busy);
    if (!d) {
      d = new Decal(this.time);
      this.parent.add(d.mesh);
      this.all.push(d);
    }
    d.busy = true;
    return d;
  }
  release(d: Decal | null | undefined) {
    if (!d) return;
    d.busy = false;
    d.hide();
  }
}

type Fading = { mesh: THREE.Mesh; life: number; max: number; grow: number; base: number; alpha: number; flip?: number; roll?: number };

/** Per-vertex brightness: with additive blending black is clear, so a shape can taper without a texture. */
function shade(g: THREE.BufferGeometry, f: (x: number, y: number) => number) {
  const p = g.getAttribute("position");
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.fill(f(p.getX(i), p.getY(i)), i * 3, i * 3 + 3);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

/**
 * Short-lived additive meshes: swing arcs and shockwave rings.
 *
 * PERF-FLICKER: meshes and their materials are pooled. Each arc used to get a new material that was disposed 0.16 s
 * later; when the last material of a kind is disposed three.js deletes its shader program, so the next swing compiled
 * and linked it again: a shader-compile stall on swings and hits throughout combat. A finished flash is now hidden and
 * reused, and its material lives as long as the pool.
 */
export class Flashes {
  private items: Fading[] = [];
  private free: THREE.Mesh[] = [];
  /** a swing: thin and bright at the leading edge (+angle), gone at the tail and toward the hand */
  private arcGeo = shade(new THREE.RingGeometry(0.62, 1.0, 20, 3, -1.2, 2.4), (x, y) => {
    const along = (Math.atan2(y, x) + 1.2) / 2.4;
    const out = (Math.hypot(x, y) - 0.62) / 0.38;
    return Math.max(0, out) ** 1.3 * Math.max(0, along) ** 1.2 * Math.min(1, (1 - along) * 9);
  });
  private ringGeo = shade(new THREE.RingGeometry(0.85, 1.0, 40), () => 1);
  /** a cut: a sliver of light, bright in the middle */
  private cutGeo = shade(new THREE.CircleGeometry(0.5, 4), (x, y) => (Math.hypot(x, y) < 0.01 ? 1 : 0));
  /** the camera's own quaternion (live), so that cuts face the eye */
  eye: THREE.Quaternion | null = null;
  private parent: THREE.Object3D;
  constructor(parent: THREE.Object3D) { this.parent = parent; }
  private take(geo: THREE.BufferGeometry, color: number, opacity: number) {
    let m = this.free.pop();
    if (!m) {
      m = tag(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), "fx");
      m.renderOrder = 7;
      this.parent.add(m);
    }
    m.geometry = geo;
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.setHex(color);
    mat.opacity = opacity;
    m.rotation.set(0, 0, 0, "XYZ");
    m.visible = true;
    return m;
  }
  arc(x: number, y: number, z: number, yaw: number, radius: number, vertical: boolean, color = 0xffe6b8, flip = false) {
    const m = this.take(this.arcGeo, color, 0.7);
    m.position.set(x, y, z);
    // the arc opens along the way you face; `flip` sweeps it the other way across, it does not turn it round
    if (vertical) m.rotation.set(0.95, yaw - Math.PI / 2, Math.PI / 4, "YXZ"); // leaning, or from behind it is only a line
    else m.rotation.set(-Math.PI / 2, 0, yaw - Math.PI / 2, "YXZ");
    // an overhead blow comes down: its leading edge is the low end
    const f = vertical || flip ? -1 : 1;
    m.scale.set(radius, radius * f, radius);
    this.items.push({ mesh: m, life: 0.16, max: 0.16, grow: 0.15, base: radius, alpha: 0.7, flip: f });
  }
  /** Where a blade met a body: `size` metres long, leaning by `roll` on the screen. */
  cut(x: number, y: number, z: number, size: number, roll: number, color = 0xfff0d8) {
    const m = this.take(this.cutGeo, color, 1);
    m.position.set(x, y, z);
    this.items.push({ mesh: m, life: 0.13, max: 0.13, grow: size * 0.35, base: size, alpha: 1, roll });
    this.pose(this.items[this.items.length - 1], size);
  }
  private pose(f: Fading, s: number) {
    if (f.roll === undefined) return void f.mesh.scale.set(s, s * (f.flip ?? 1), s);
    if (this.eye) f.mesh.quaternion.copy(this.eye);
    f.mesh.rotateZ(f.roll);
    f.mesh.scale.set(s, 0.14 * f.base * (f.life / f.max), 1);
  }
  ring(x: number, y: number, z: number, radius: number, color = 0xffd9a0, life = 0.5) {
    const m = this.take(this.ringGeo, color, 0.8);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.15, z);
    m.scale.setScalar(0.3);
    this.items.push({ mesh: m, life, max: life, grow: radius, base: 0.3, alpha: 0.8 });
  }
  update(dt: number) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i];
      f.life -= dt;
      const t = 1 - Math.max(0, f.life) / f.max;
      if (f.roll !== undefined && !this.eye) f.mesh.quaternion.identity();
      this.pose(f, f.base + f.grow * t);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * f.alpha;
      if (f.life <= 0) {
        f.mesh.visible = false;
        this.free.push(f.mesh);
        this.items.splice(i, 1);
      }
    }
  }
}

/** A thin brass beam between two points (Cookie's button-eye beam). */
export class Beam {
  mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  constructor(parent: THREE.Object3D) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    g.translate(0, 0.5, 0);
    g.rotateX(Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    this.mesh = tag(new THREE.Mesh(g, this.mat), "fx");
    this.mesh.visible = false;
    this.mesh.renderOrder = 8;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  show(from: THREE.Vector3, to: THREE.Vector3, width: number, opacity: number) {
    this.mesh.visible = true;
    this.mesh.position.copy(from);
    this.mesh.lookAt(to);
    this.mesh.scale.set(width, width, from.distanceTo(to));
    this.mat.opacity = opacity;
  }
  hide() {
    this.mesh.visible = false;
  }
}

/** A fading ribbon swept out by a blade: sampled base and tip positions joined into a strip. */
export class Trail {
  mesh: THREE.Mesh;
  private pos: Float32Array;
  private alpha: Float32Array;
  private pts: { b: THREE.Vector3; t: THREE.Vector3; age: number }[] = [];
  private mat: THREE.ShaderMaterial;
  private n: number;
  private life: number;
  constructor(parent: THREE.Object3D, n = 16, life = 0.2) {
    this.n = n; this.life = life;
    this.pos = new Float32Array(n * 6);
    this.alpha = new Float32Array(n * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("aA", new THREE.BufferAttribute(this.alpha, 1));
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(0xfff0d0) } },
      vertexShader: /* glsl */ `attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uC; varying float vA; void main() { gl_FragColor = vec4(uC * vA, vA); }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = tag(new THREE.Mesh(g, this.mat), "fx");
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }
  /** Call every frame; pass the blade's base and tip while it is cutting, nothing otherwise. */
  update(dt: number, base?: THREE.Vector3, tip?: THREE.Vector3, color = 0xfff0d0, strength = 0.5) {
    for (const p of this.pts) p.age += dt;
    while (this.pts.length && this.pts[this.pts.length - 1].age > this.life) this.pts.pop();
    if (base && tip) {
      this.pts.unshift({ b: base.clone(), t: tip.clone(), age: 0 });
      if (this.pts.length > this.n) this.pts.pop();
      this.mat.uniforms.uC.value.setHex(color).multiplyScalar(strength);
    }
    const m = this.pts.length;
    this.mesh.visible = m > 1;
    if (m < 2) return;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, m - 1)];
      const a = i < m ? 1 - p.age / this.life : 0;
      this.pos.set([p.b.x, p.b.y, p.b.z, p.t.x, p.t.y, p.t.z], i * 6);
      this.alpha[i * 2] = 0;
      this.alpha[i * 2 + 1] = a * a;
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aA.needsUpdate = true;
  }
}
