/**
 * What stands over what: a small picture of the land round the camera from straight above, holding only heights. Rain
 * stops at it, splashes land on it, eaves drip from its edges, and nothing under it is wet or snowed on.
 *
 * It is drawn again only when the camera has gone some way or a few seconds have passed, never on Low, and only while
 * there is weather to keep off.
 */
import * as THREE from "three";
import { tagOf } from "../engine/tag.ts";
import { roofTexture, SKY_NOW } from "./weathered.ts";

export const SPAN = 64;
const SIZE = 512, STEP = 7, STALE = 6;
/** heights are kept relative to the camera's, so that half floats are exact to a centimetre or two */
const UP = 60;

const VERT = /* glsl */ `
  #include <common>
  #include <batching_pars_vertex>
  varying float vUp;
  void main() {
    #include <batching_vertex>
    #include <begin_vertex>
    #include <project_vertex>
    vUp = mvPosition.z + ${UP.toFixed(1)};
  }`;

const KEEP = new Set(["terrain", "building", "prop", "water"]);

/** Does this keep the rain off, or catch it? Leaves let it through; people and beasts move too much to be asked. */
export function sheds(o: THREE.Object3D): boolean {
  const m = o as THREE.Mesh & { isSkinnedMesh?: boolean };
  if (!m.isMesh || m.isSkinnedMesh) return false;
  const cat = tagOf(m).cat, mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material;
  if (!cat || !KEEP.has(cat) || mat.alphaTest > 0) return false;
  return cat === "water" || (!mat.transparent && mat.depthWrite);
}

export class Roofs {
  #target: THREE.WebGLRenderTarget | null = null;
  #cam = new THREE.OrthographicCamera(-SPAN / 2, SPAN / 2, SPAN / 2, -SPAN / 2, 0, UP * 2.5);
  #scene = new THREE.Scene();
  #mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: "varying float vUp; void main() { gl_FragColor = vec4(vUp, 0.0, 0.0, 1.0); }", side: THREE.DoubleSide });
  #at = new THREE.Vector3(Infinity, 0, 0);
  #t = -Infinity;
  #clear = new THREE.Color();

  constructor() {
    this.#scene.matrixWorldAutoUpdate = false;
    this.#scene.overrideMaterial = this.#mat;
    this.#cam.rotation.x = -Math.PI / 2;
  }

  /** Call from inside a frame, before anything that asks. */
  look(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, eye: THREE.Vector3, now: number) {
    if (Math.hypot(eye.x - this.#at.x, eye.z - this.#at.z) < STEP && Math.abs(eye.y - this.#at.y) < 12 && Math.abs(now - this.#t) < STALE) return;
    this.#target ??= new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, format: THREE.RedFormat, generateMipmaps: false });
    const texel = SPAN / SIZE;
    this.#at.set(Math.round(eye.x / texel) * texel, eye.y, Math.round(eye.z / texel) * texel);
    this.#t = now;
    this.#cam.position.set(this.#at.x, eye.y + UP, this.#at.z);
    this.#cam.updateMatrixWorld();
    const list = this.#scene.children;
    list.length = 0;
    scene.traverseVisible((o) => { if (sheds(o)) list.push(o); });
    const back = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.#clear);
    const shadows = renderer.shadowMap.autoUpdate, wants = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(this.#target);
    renderer.setClearColor(0x000000, 1);
    renderer.autoClear = true;
    renderer.render(this.#scene, this.#cam);
    renderer.autoClear = auto;
    renderer.setClearColor(this.#clear, alpha);
    renderer.setRenderTarget(back);
    renderer.shadowMap.autoUpdate = shadows;
    renderer.shadowMap.needsUpdate = wants;
    list.length = 0;
    roofTexture.sourceTexture = (renderer.properties.get(this.#target.texture) as { __webglTexture?: WebGLTexture }).__webglTexture ?? null;
    SKY_NOW[4] = this.#at.x;
    SKY_NOW[5] = this.#at.z;
    SKY_NOW[6] = 1 / SPAN;
    SKY_NOW[7] = 1;
    SKY_NOW[12] = eye.y;
  }

  /** No weather, or Low: nothing is asked, and the picture's memory is given back. */
  rest() {
    if (!this.#target) return;
    this.#target.dispose();
    this.#target = null;
    this.#at.x = Infinity;
    roofTexture.sourceTexture = null;
    SKY_NOW[7] = 0;
  }
}
