import * as THREE from "three";
import { surface } from "../engine/surface";
import { WATER } from "../engine/kit";
import { tag } from "../engine/tag";
import { selfLit } from "./cave";

/**
 * The pieces every cave is dressed with: merged kit meshes that carry the cave's baked light,
 * and still water. Shared by the Lanternvein Mine (zones/mine.ts) and the generated caves (zones/caves.ts).
 */

/** Merges placed kit pieces into one mesh, with the cave's baked light on every vertex. */
export class Dressing {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private bake: number[] = [];
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private nm = new THREE.Matrix3();
  private light = new THREE.Color();
  /** `glow` set: the piece is its own light (crystals), and `tint` is that light's colour. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, tint: THREE.Color, lightAt: ((x: number, y: number, z: number, out: THREE.Color) => THREE.Color) | null, glow = 0) {
    const p = geo.getAttribute("position"), nn = geo.getAttribute("normal"), c = geo.getAttribute("color");
    this.nm.getNormalMatrix(m);
    const flip = m.determinant() < 0;
    for (let t = 0; t < p.count; t += 3) {
      for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
        const i = t + k;
        this.v.fromBufferAttribute(p, i).applyMatrix4(m);
        this.n.fromBufferAttribute(nn, i).applyMatrix3(this.nm).normalize();
        const ramp = c ? c.getX(i) : 1;
        this.pos.push(this.v.x, this.v.y, this.v.z);
        this.nor.push(this.n.x, this.n.y, this.n.z);
        if (glow) {
          // facets catch differently, so a crystal reads as cut stone and not a blob of light
          const facet = 0.62 + 0.38 * Math.abs(this.n.x * 0.5 + this.n.y * 0.6 + this.n.z * 0.62);
          const g = ramp * facet * glow;
          this.col.push(tint.r * g + ramp * ramp * 0.35 * glow, tint.g * g + ramp * ramp * 0.35 * glow, tint.b * g + ramp * ramp * 0.35 * glow);
        } else {
          this.col.push(tint.r * ramp, tint.g * ramp, tint.b * ramp);
          const l = lightAt!(this.v.x, this.v.y, this.v.z, this.light);
          this.bake.push(l.r, l.g, l.b);
        }
      }
    }
  }
  mesh(mat: THREE.Material, name: string) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    if (this.bake.length) g.setAttribute("bake", new THREE.Float32BufferAttribute(this.bake, 3));
    const mesh = tag(new THREE.Mesh(g, mat), "prop");
    mesh.name = name;
    return mesh;
  }
}

/** Named pieces of a kit file, flattened so they can be merged. */
export function pieces(scene: THREE.Object3D) {
  const out = new Map<string, THREE.BufferGeometry>();
  scene.updateWorldMatrix(true, true);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const name = (m.name || m.parent?.name || "").replace(/_\d+$/, "");
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
    out.set(name, g);
  });
  return out;
}

/**
 * Still water that carries the light baked around it: the glow, broken up by slow ripples.
 * `tint` is the water's own colour (black-teal for a lake, white-blue for ice, orange for molten rock)
 * and `glow` how much of the baked light it gives back.
 */
export function caveWater(lightAt: (x: number, y: number, z: number, out: THREE.Color) => THREE.Color, x: number, z: number, radius: number, level: number, tint: [number, number, number] = [0.1, 0.27, 0.31], glow = 1.6, self = 0) {
  const g = new THREE.RingGeometry(0.01, radius, 40, 9);
  g.rotateX(-Math.PI / 2);
  g.translate(x, level, z);
  const p = g.getAttribute("position"), col: number[] = [], bake: number[] = [], l = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    col.push(tint[0], tint[1], tint[2]);
    lightAt(p.getX(i), level + 0.5, p.getZ(i), l);
    bake.push(l.r * glow + self, l.g * glow + self, l.b * glow + self);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("bake", new THREE.Float32BufferAttribute(bake, 3));
  const mat = selfLit(surface({ vertexColors: true, transparent: true, opacity: 0.84, depthWrite: false }));
  const lit = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    lit.call(mat, shader, renderer);
    shader.uniforms.uWTime = WATER.uWTime;
    shader.vertexShader = shader.vertexShader
      .replace("varying vec3 vBake;", "varying vec3 vBake;\nvarying vec2 vStill;")
      .replace("vBake = bake;", "vBake = bake;\nvStill = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("varying vec3 vBake;", "varying vec3 vBake;\nvarying vec2 vStill;\nuniform float uWTime;")
      .replace(
        "totalEmissiveRadiance += diffuseColor.rgb * vBake;",
        `float ripA = sin(vStill.x * 3.1 + uWTime * 0.55) * sin(vStill.y * 2.7 - uWTime * 0.43);
        float ripB = sin((vStill.x + vStill.y) * 5.3 - uWTime * 0.8);
        totalEmissiveRadiance += diffuseColor.rgb * vBake * (0.72 + 0.34 * ripA + 0.16 * ripB * ripA);`,
      );
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}|still`;
  const mesh = tag(new THREE.Mesh(g, mat), "water");
  mesh.name = "still-water";
  mesh.renderOrder = 2;
  return mesh;
}
