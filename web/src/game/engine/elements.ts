import * as THREE from "three";
import { tag } from "./tag.ts";

/**
 * Low-tier bridge for the patch.gg Elements spell vocabulary. The gameplay owns
 * the projectile and heal rules; this pooled GPU burst only supplies the visual
 * cue for the existing Fireball and Aegis casts, so it cannot affect mechanics.
 */
export class ElementsVisuals {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly life: Float32Array;
  private readonly max: Float32Array;
  private readonly start: THREE.Vector3[];
  private readonly end: THREE.Vector3[];
  private readonly phase: Float32Array;

  private readonly capacity: number;
  constructor(capacity = 96) {
    this.capacity = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.max = new Float32Array(capacity);
    this.phase = new Float32Array(capacity);
    this.start = Array.from({ length: capacity }, () => new THREE.Vector3());
    this.end = Array.from({ length: capacity }, () => new THREE.Vector3());
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("pcolor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 380 } },
      vertexShader: `attribute vec3 pcolor; varying vec3 vColor; uniform float uScale; void main(){vColor=pcolor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(80.0,uScale/max(0.2,-mv.z)); gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `varying vec3 vColor; void main(){vec2 p=gl_PointCoord-0.5; float a=smoothstep(0.25,0.0,dot(p,p))*0.9; if(a<0.01) discard; gl_FragColor=vec4(vColor,a);}`,
    });
    this.points = tag(new THREE.Points(geometry, material), "fx");
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  cast(spell: "Fireball" | "Aegis" | "Arcane Barrage", from: THREE.Vector3, to = from) {
    const color = spell === "Fireball" ? [1, 0.22, 0.03] : spell === "Aegis" ? [0.35, 0.9, 1] : [0.75, 0.35, 1];
    for (let i = 0; i < 18; i++) {
      const slot = this.findSlot();
      this.start[slot].copy(from);
      this.end[slot].copy(to);
      this.life[slot] = this.max[slot] = 0.45 + (i % 5) * 0.06;
      this.phase[slot] = i / 18;
      this.col[slot * 3] = color[0]; this.col[slot * 3 + 1] = color[1]; this.col[slot * 3 + 2] = color[2];
      this.pos[slot * 3] = from.x; this.pos[slot * 3 + 1] = from.y; this.pos[slot * 3 + 2] = from.z;
    }
    (this.points.geometry.getAttribute("pcolor") as THREE.BufferAttribute).needsUpdate = true;
  }

  update(dt: number) {
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -10000; continue; }
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -10000; continue; }
      const t = 1 - Math.max(0, this.life[i]) / this.max[i];
      const wobble = Math.sin(t * 22 + this.phase[i] * 9) * 0.08 * (1 - t);
      this.pos[i * 3] = THREE.MathUtils.lerp(this.start[i].x, this.end[i].x, t) + wobble;
      this.pos[i * 3 + 1] = THREE.MathUtils.lerp(this.start[i].y, this.end[i].y, t) + Math.sin(t * 18 + this.phase[i]) * 0.06;
      this.pos[i * 3 + 2] = THREE.MathUtils.lerp(this.start[i].z, this.end[i].z, t) + wobble;
    }
    (this.points.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.capacity);
  }

  private findSlot() {
    let slot = 0;
    for (let i = 1; i < this.capacity; i++) if (this.life[i] < this.life[slot]) slot = i;
    return slot;
  }
}
