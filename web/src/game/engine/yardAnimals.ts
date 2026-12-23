import * as THREE from "three";
import type { DisposeLater } from "./dispose";
import { tag } from "./tag.ts";
import type { Beast } from "../play/yard.ts";

/**
 * Draws Hearthfen's hens and yard cat. Each file holds one low-poly skin (hen 760 triangles, cat 1,300) and its captured
 * movement as rows of vertex positions, made by scripts/yard-animals/bake.mjs. The rows go into a texture that the
 * vertex shader blends between, so every hen is one instanced draw call with no bones or mixers on the CPU.
 */

const FILES = {
  hen: new URL("../assets/yard_hen.bin", import.meta.url).href,
  cat: new URL("../assets/yard_cat.bin", import.meta.url).href,
};

type Clip = { row: number; frames: number; seconds: number; speed?: number };
export type YardModel = {
  vertices: number; triangles: number; rows: number; coats: string[]; scale: number; clips: Record<string, Clip>;
  index: Uint16Array; position: Int16Array; color: Uint8Array; normal: Int8Array;
};

/** Reads a yard_*.bin; throws when it is not one. */
export function readYardModel(buf: ArrayBuffer): YardModel {
  const v = new DataView(buf);
  if (buf.byteLength < 8 || v.getUint32(0, false) !== 0x59415244) throw new Error("not a yard animal file");
  const headLen = v.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, headLen)));
  const n = head.vertices * 3, up4 = (x: number) => (x + 3) & ~3;
  let at = 8 + headLen;
  const index = new Uint16Array(buf, at, head.triangles * 3);
  at = up4(at + index.byteLength);
  const position = new Int16Array(buf, at, head.rows * n);
  at = up4(at + position.byteLength);
  const color = new Uint8Array(buf, at, head.coats.length * head.vertices * 4);
  at += color.byteLength;
  return { ...head, index, position, color, normal: new Int8Array(buf, at, head.rows * n) };
}

/** The two rows an act is between, and how far. `at` is metres for a moving act, seconds for a standing one. */
export function frameOf(clip: Clip, at: number): [number, number, number] {
  const f = (((at / (clip.speed ? clip.speed * clip.seconds : clip.seconds)) % 1) + 1) % 1 * clip.frames;
  const a = Math.floor(f) % clip.frames;
  return [clip.row + a, clip.row + ((a + 1) % clip.frames), f - Math.floor(f)];
}

const VERT = `
attribute vec4 aNow;
attribute vec4 aWas;
uniform highp sampler2D uPos;
uniform highp sampler2D uNrm;
uniform sampler2D uCoat;
vec3 yardAt(highp sampler2D t, vec4 f) {
  return mix(texelFetch(t, ivec2(gl_VertexID, int(f.x)), 0).xyz, texelFetch(t, ivec2(gl_VertexID, int(f.y)), 0).xyz, f.z);
}
vec3 yard(highp sampler2D t) {
  vec3 p = yardAt(t, aNow);
  return aNow.w < 1.0 ? mix(yardAt(t, aWas), p, aNow.w) : p;
}`;

/** a little over life size, as the people are, so they read on a phone */
const SIZE = { hen: 1.2, cat: 1.35 } as const;

type Slot = { act: string; was: [number, number, number]; now: [number, number, number]; fade: number };

export class YardBatch {
  readonly kind: "hen" | "cat";
  readonly count: number;
  mesh: THREE.InstancedMesh | null = null;
  triangles = 0;
  private model: YardModel | null = null;
  private slots: Slot[] = [];
  private owned: { dispose: () => void }[] = [];
  private gone = false;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(parent: THREE.Object3D, kind: "hen" | "cat", count: number, area: THREE.Sphere, shadows: boolean) {
    this.kind = kind;
    this.count = count;
    fetch(FILES[kind])
      .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); })
      .then((b) => { if (!this.gone) this.build(parent, readYardModel(b), area, shadows); })
      .catch((e) => console.warn(`[yard] the ${kind} did not load: ${e instanceof Error ? e.message : e}`));
  }

  private build(parent: THREE.Object3D, d: YardModel, area: THREE.Sphere, shadows: boolean) {
    const n = d.vertices, texels = n * d.rows;
    const pos = new Float32Array(texels * 4), nrm = new Float32Array(texels * 4);
    for (let i = 0; i < texels; i++) for (let c = 0; c < 3; c++) {
      pos[i * 4 + c] = (d.position[i * 3 + c] / 32767) * d.scale;
      nrm[i * 4 + c] = d.normal[i * 3 + c] / 127;
    }
    const table = (data: Float32Array | Uint8Array, h: number, type: THREE.TextureDataType) => {
      const t = new THREE.DataTexture(data as Float32Array<ArrayBuffer>, n, h, THREE.RGBAFormat, type);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      this.owned.push(t);
      return t;
    };
    const coat = table(new Uint8Array(d.color), d.coats.length, THREE.UnsignedByteType);
    coat.colorSpace = THREE.SRGBColorSpace;
    const uniforms = { uPos: { value: table(pos, d.rows, THREE.FloatType) }, uNrm: { value: table(nrm, d.rows, THREE.FloatType) }, uCoat: { value: coat } };

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => pos[Math.floor(i / 3) * 4 + (i % 3)]), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => nrm[Math.floor(i / 3) * 4 + (i % 3)]), 3));
    geo.setIndex(new THREE.BufferAttribute(d.index, 1));
    for (const name of ["aNow", "aWas"]) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(this.count * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
    }
    geo.setAttribute("aCoat", new THREE.InstancedBufferAttribute(Float32Array.from({ length: this.count }, (_, i) => i % d.coats.length), 1));
    const patch = (lit: boolean) => (sh: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n${VERT}\nattribute float aCoat;\n${lit ? "varying vec3 vCoat;" : ""}`)
        .replace("#include <beginnormal_vertex>", lit ? "vec3 objectNormal = normalize(yard(uNrm));" : "#include <beginnormal_vertex>")
        .replace("#include <begin_vertex>", `vec3 transformed = yard(uPos);${lit ? "\nvCoat = texelFetch(uCoat, ivec2(gl_VertexID, int(aCoat)), 0).rgb;" : ""}`);
      if (lit) sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vCoat;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vCoat;");
    };
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = patch(true);
    mat.customProgramCacheKey = () => "yard-animal";
    const mesh = new THREE.InstancedMesh(geo, mat, this.count);
    mesh.name = "yard-" + this.kind;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // the whole flock is culled as one: nothing is drawn while the yard is off screen
    mesh.boundingSphere = area;
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    if (shadows) {
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      depth.onBeforeCompile = patch(false);
      depth.customProgramCacheKey = () => "yard-animal-depth";
      mesh.customDepthMaterial = depth;
      this.owned.push(depth);
    }
    tag(mesh, "actor");
    this.owned.push(geo, mat, mesh);
    this.slots = Array.from({ length: this.count }, () => ({ act: "", was: [0, 0, 0], now: [0, 0, 0], fade: 1 }));
    this.model = d;
    this.triangles = d.triangles;
    this.mesh = mesh;
    parent.add(mesh);
  }

  set(dt: number, beasts: readonly Beast[], show: boolean, groundAt: (x: number, z: number) => number) {
    const mesh = this.mesh, d = this.model;
    if (!mesh || !d) return;
    mesh.visible = show && beasts.some((b) => !b.hidden);
    if (!mesh.visible) return;
    const now = mesh.geometry.getAttribute("aNow") as THREE.InstancedBufferAttribute, was = mesh.geometry.getAttribute("aWas") as THREE.InstancedBufferAttribute;
    beasts.forEach((b, i) => {
      const s = this.slots[i];
      if (s.act !== b.act) {
        // hold the pose it was in and ease out of it
        s.was = s.now;
        s.fade = s.act ? 0 : 1;
        s.act = b.act;
      }
      s.fade = Math.min(1, s.fade + dt / (b.act === "run" ? 0.12 : b.act === "groom" || b.act === "loaf" || b.act === "sit" ? 0.6 : 0.3));
      const size = SIZE[this.kind] * (0.94 + ((i * 5) % 7) * 0.025), clip = d.clips[b.act] ?? d.clips.idle;
      // a bigger bird takes a longer stride for the same ground covered
      s.now = frameOf(clip, clip.speed ? b.at / size : b.at);
      now.setXYZW(i, ...s.now, s.fade);
      was.setXYZW(i, ...s.was, 1);
      const k = b.hidden ? 0 : size;
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, b.yaw);
      mesh.setMatrixAt(i, this.m.compose(this.p.set(b.x, b.hidden ? -50 : groundAt(b.x, b.z), b.z), this.q, this.s.set(k, k, k)));
    });
    now.needsUpdate = was.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(defer?: DisposeLater) {
    this.gone = true;
    this.mesh?.parent?.remove(this.mesh);
    for (const r of this.owned) defer ? defer(r) : r.dispose();
    this.owned = [];
    this.mesh = null;
    this.model = null;
  }
}
