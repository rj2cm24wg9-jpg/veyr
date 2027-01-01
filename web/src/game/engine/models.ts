import * as THREE from "three";
import { tag } from "./tag.ts";
import { lightByTheWorld } from "../look/selflit.ts";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { decoderReady, ktx2Plugin } from "./ktx2.ts";
import type { DisposeLater } from "./dispose";
import { StruckPaint } from "./struckpaint.ts";
import { foldBind, usedBones } from "./skin.ts";
import { LOW_TIER_MODELS, lowTier, tierPropUrl } from "./lowTier.ts";
import { mergeSkinnedParts } from "./partmerge.ts";
import { acquireRef, releaseRef, zeroAfterUse } from "./refcount.ts";
import { meshy19Ktx2Urls } from "./meshy19.ts";
import { toolkitKtx2Urls } from "./toolkit.ts";
import { loadClips } from "./anim/markers.ts";
import { meshy18Ktx2Urls } from "./meshy18.ts";
import { meshy21Ktx2Urls } from "./meshy21.ts";
import { weapons01Ktx2Urls } from "./weapons01.ts";
import { NIGHT_CREATURE_MODELS } from "./nightCreatures.ts";
import { BEAST_MODELS } from "./beasts.ts";

/** A loaded glTF character: the scene to clone per actor and its animation clips by name. */
export type ModelTemplate = { scene: THREE.Object3D; clips: Map<string, THREE.AnimationClip> };

const cache = new Map<string, ModelTemplate>();
const pending = new Map<string, Promise<ModelTemplate>>();
const users = new Map<ModelTemplate, number>();
let loader: GLTFLoader | null = null;

// MESHY-19 GLBs carry embedded KTX2 textures, so they need a KTX2Loader whatever
// the ktx2 flag says — the flag governs the older models' optional atlas swap
// (engine/ktx2.ts), not embedded textures. Same pattern as npcdress bodies2().
// The game hands over its renderer (Game.ts, next to setNpcRenderer); until then,
// or if the transcoder fails, these loads reject and callers fall back.
let modelRenderer: THREE.WebGLRenderer | null = null;
export const setModelRenderer = (r: THREE.WebGLRenderer) => {
  modelRenderer = r;
};
let ktx2LoaderP: Promise<GLTFLoader> | null = null;
function ktx2CapableLoader(): Promise<GLTFLoader> {
  if (!modelRenderer) return Promise.reject(new Error("no renderer yet"));
  const r = modelRenderer;
  return (ktx2LoaderP ??= import("three/examples/jsm/loaders/KTX2Loader.js").then(async ({ KTX2Loader: K }) => {
    const ktx2 = await decoderReady(new K().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).setWorkerLimit(2).detectSupport(r));
    return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
  }).catch((e) => {
    ktx2LoaderP = null; // the next model asks again
    throw e;
  }));
}
/** URLs whose embedded textures are KTX2 (MESHY-19 + MESHY-18 + MESHY-21 + WEAPONS-01/02 + TOOLKIT-01; the pine impostor is a standalone .ktx2 so it is not listed). */
const KTX2_URLS = new Set([...meshy19Ktx2Urls(), ...meshy18Ktx2Urls(), ...meshy21Ktx2Urls(), ...weapons01Ktx2Urls(), ...toolkitKtx2Urls()]);
// PERF-02: Low-tier stand-ins (lowTier.ts) carry their base model's embedded KTX2 texture.
for (const u of Object.values(LOW_TIER_MODELS)) KTX2_URLS.add(u);
// STEVIE-01: the boss of Burger Land carries a KTX2 atlas
KTX2_URLS.add("/models/shared_boss_stevie_a.glb");
for (const u of NIGHT_CREATURE_MODELS) KTX2_URLS.add(u);
// the boar and the crocodile: without this they never load, and the stand-in body stays
for (const u of BEAST_MODELS) KTX2_URLS.add(u);

let warmer: ((root: THREE.Object3D, pictures: boolean) => Promise<unknown>) | null = null;
/** The game gets a new model's pictures and shaders ready here, so that its first draw does not have to wait for them. */
export const setModelWarmer = (w: typeof warmer) => { warmer = w; };
/** Resolves once `root` is warm, or cannot be; null when there is nothing to wait for. */
export const warmModel = (root: THREE.Object3D, pictures = true): Promise<void> | null => warmer && Promise.resolve(root).then((r) => warmer!(r, pictures)).then(() => {}, () => {});

export function loadModel(asked: string): Promise<ModelTemplate> {
  const url = tierPropUrl(asked);
  const hit = pending.get(url);
  if (hit) return hit;
  loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // GX-B02: with veyrmarch.ff.ktx2 on, a model's atlas comes from its KTX2 file (a loader per model, as the plugin is per model)
  const plugin = ktx2Plugin(url);
  let l = loader;
  if (plugin) {
    l = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    // ahead of the loader's own WebP texture plugin: the first to answer wins (`pluginCallbacks` is not in three's types)
    (l as unknown as { pluginCallbacks: unknown[] }).pluginCallbacks.unshift(plugin);
  }
  const load = KTX2_URLS.has(url) ? ktx2CapableLoader().then((kl) => kl.loadAsync(url)) : l.loadAsync(url);
  const p = load.then((g) => {
    lightByTheWorld(g.scene);
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      // PERF-01: only skinned meshes skip frustum culling. A skinned mesh's
      // bounds follow its bones, so three.js cannot cull it reliably from the
      // bind-pose geometry; every other loaded mesh culls normally, so
      // off-screen props and actors stop drawing (twice: main + shadow pass).
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
    });
    const t = { scene: g.scene, clips: new Map(g.animations.map((c) => [c.name, c])) };
    const ready = () => {
      cache.set(url, t);
      return t;
    };
    // people's bodies are repainted before they are worn, so the pictures they come with are not worth sending
    return warmModel(g.scene, !Object.values<string>(ADV).includes(url))?.then(ready) ?? ready();
  });
  pending.set(url, p);
  // A failed load leaves no stale entry: a later call retries instead of reusing the rejection.
  p.catch(() => {
    if (pending.get(url) === p) pending.delete(url);
  });
  return p;
}

export const modelReady = (url: string) => cache.get(url);
/** townsfolk's bodies still being warmed or waiting to be put together, and how long a frame may spend on that (npcdress.ts) */
export const dressing = { count: 0, ms: 4 };
/** models asked for and not yet arrived (or failed) */
export const modelsLoading = () => pending.size - cache.size + dressing.count;

/** Keeps models that are waiting to be worn from being evicted; call the result to let them go. */
export function holdModels(...held: ModelTemplate[]) {
  for (const t of held) acquireRef(users, t);
  return () => { for (const t of held) releaseRef(users, t); };
}

/**
 * Takes swatches of an atlas (`px`, `across` pixels wide, in cells of `w` by `h`) to a new hue, each keeping its shading.
 * `jobs` are column, row and colour. Below the top row a grey or white swatch (steel, linen) stays as it is.
 */
export function repaint(px: Uint8ClampedArray, across: number, w: number, h: number, jobs: [number, number, number][]) {
  for (const [col, row, hex] of jobs) {
    const from = (row * h * across + col * w) * 4, to = from + h * across * 4;
    let sum = 0, sat = 0;
    for (let y = from; y < to; y += across * 4) for (let i = y; i < y + w * 4; i += 4) {
      sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
      sat += Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]);
    }
    const n = w * h;
    if (row > 0 && sat / n < 40) continue;
    const mean = sum / n || 1;
    const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
    for (let y = from; y < to; y += across * 4) for (let i = y; i < y + w * 4; i += 4) {
      const k = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / mean;
      px[i] = Math.min(255, r * k);
      px[i + 1] = Math.min(255, g * k);
      px[i + 2] = Math.min(255, b * k);
    }
  }
}

function collectTextures(value: unknown, out: Set<THREE.Texture>, seen: Set<object>) {
  if (!value || typeof value !== "object") return;
  const candidate = value as { isTexture?: boolean };
  if (candidate.isTexture) {
    out.add(value as THREE.Texture);
    return;
  }
  if (seen.has(value)) return;
  seen.add(value);
  if (value instanceof Map || value instanceof Set) {
    for (const item of value.values()) collectTextures(item, out, seen);
  } else if (Array.isArray(value)) {
    for (const item of value) collectTextures(item, out, seen);
  } else {
    for (const item of Object.values(value)) collectTextures(item, out, seen);
  }
}

export function evictUnusedModels(defer: DisposeLater) {
  for (const [url, tpl] of cache) {
    if (!zeroAfterUse(users, tpl)) continue;
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    const seen = new Set<object>();
    tpl.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      geometries.add(mesh.geometry);
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        materials.add(material);
        collectTextures(material, textures, seen);
      }
    });
    for (const resource of geometries) defer(resource);
    for (const resource of materials) defer(resource);
    for (const resource of textures) defer(resource);
    cache.delete(url);
    pending.delete(url);
    users.delete(tpl);
  }
}

/**
 * One on-screen instance of a model. `pose` names the clip that should be showing; the actor
 * cross-fades to it. Looping clips run on their own clock, scrubbed clips are placed at `at` (0..1).
 */
export class ModelActor {
  root: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current = "";
  private mats: THREE.MeshStandardMaterial[] = [];
  private allMats: THREE.MeshStandardMaterial[] = [];
  private skeletons = new Set<THREE.Skeleton>();
  private ownedTextures = new Set<THREE.Texture>();
  private ownedGeometries = new Set<THREE.BufferGeometry>();
  private ownedMaterials = new Set<THREE.Material>();
  private disposed = false;
  private templateRefs: ModelTemplate[];
  /** True for a Meshy hero actor (makeMeshyPlayer): its own Mixamo clips drive it, never the KayKit set. */
  meshy = false;
  /** Materials of grafted armour, which keep their own cloth colours. */
  private worn = new Set<THREE.MeshStandardMaterial>();

  private head: THREE.Object3D | undefined;
  handR: THREE.Object3D | undefined;
  handL: THREE.Object3D | undefined;
  private tpl: ModelTemplate;
  private headScale: number;

  /** `headScale` shrinks a stock model's oversized head toward the game's own proportions; `tint` mutes its colours. */
  constructor(tpl: ModelTemplate, scale: number, headScale = 1, tint = 0xffffff, anim?: ModelTemplate) {
    this.tpl = tpl;
    this.headScale = headScale;
    this.templateRefs = [tpl, ...(anim ? [anim] : [])];
    for (const template of this.templateRefs) acquireRef(users, template);
    if (anim) this.tpl = { scene: tpl.scene, clips: anim.clips };
    this.root = tag(cloneSkinned(tpl.scene), "actor");
    this.root.scale.setScalar(scale);
    const skinned: THREE.SkinnedMesh[] = [];
    this.root.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) skinned.push(sm);
    });
    for (const sm of skinned) {
      let shared: THREE.Skeleton | undefined;
      let bind: THREE.Matrix4 | undefined;
      const used = usedBones(sm.geometry);
      for (const skeleton of this.skeletons) {
        if (!sameBones(sm.skeleton.bones, skeleton.bones)) continue;
        const folded = foldBind(skeleton.boneInverses, sm.skeleton.boneInverses, sm.bindMatrix, used);
        if (!folded) continue;
        shared = skeleton;
        bind = folded;
        break;
      }
      if (shared && bind) {
        const cloned = sm.skeleton;
        sm.bind(shared, bind);
        if (cloned !== shared) cloned.dispose();
      } else this.skeletons.add(sm.skeleton);
    }
    this.mixer = new THREE.AnimationMixer(this.root);
    const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      let mine = own.get(src);
      if (!mine) {
        mine = src.clone();
        mine.color.multiply(new THREE.Color(tint));
        // flat-colour atlases ship too glossy; a body with a real roughness map knows better
        if (!mine.roughnessMap) mine.roughness = Math.max(mine.roughness, 0.85);
        own.set(src, mine);
        this.allMats.push(mine);
        if (!src.emissiveMap && src.emissive.getHex() === 0) this.mats.push(mine);
      }
      m.material = mine;
    });
    this.head = this.root.getObjectByName("head");
    this.handR = this.root.getObjectByName("handslotr");
    this.handL = this.root.getObjectByName("handslotl");
  }

  /**
   * Repaint palette swatches of a KayKit adventurer's atlas: skin, hair and the two main cloth colours.
   * The atlas is an 8 x 4 grid of gradient swatches; each keeps its shading and takes the new hue.
   */
  recolour(c: { skin?: number; hair?: number; coat?: number }) {
    if (this.disposed) return this;
    const jobs: [number, number, number][] = [];
    if (c.skin !== undefined) jobs.push([0, 0, c.skin]);
    if (c.hair !== undefined) jobs.push([1, 0, c.hair]);
    if (c.coat !== undefined) jobs.push([0, 1, c.coat], [1, 1, c.coat]);
    // GX-B02: a compressed (KTX2) atlas cannot be drawn to a canvas. Swap in the image from the .glb, then repaint.
    const packed = new Set(this.allMats.map((m) => m.map).filter((t): t is THREE.Texture => !!t?.userData.embedded));
    if (packed.size) {
      Promise.all([...packed].map((t) => (t.userData.embedded as () => Promise<THREE.Texture>)().then((e) => [t, e] as const))).then((pairs) => {
        if (this.disposed) return;
        const plain = new Map(pairs);
        for (const m of this.allMats) {
          const e = m.map && plain.get(m.map);
          if (e) { m.map = e; m.needsUpdate = true; }
        }
        this.recolour(c);
      }, () => {});
      return this;
    }
    const done = new Map<THREE.Texture, THREE.Texture>();
    for (const m of this.allMats) {
      const src = m.map;
      const img = src?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
      if (!src || !img || !img.width) continue;
      let tex = done.get(src);
      if (!tex) {
        const cv = document.createElement("canvas");
        cv.width = img.width;
        cv.height = img.height;
        const g = cv.getContext("2d", { willReadFrequently: true }); // kept off the graphics card: a read back waits for it
        if (!g) return this;
        try {
          g.drawImage(img, 0, 0);
          const w = Math.floor(cv.width / 8), h = Math.floor(cv.height / 4);
          const d = g.getImageData(0, 0, w * 2, h * 2); // the jobs are all in this corner
          repaint(d.data, w * 2, w, h, jobs.filter(([, row]) => row === 0 || !this.worn.has(m)));
          g.putImageData(d, 0, 0);
        } catch {
          return this;
        }
        tex = new THREE.CanvasTexture(cv);
        this.ownedTextures.add(tex);
        tex.flipY = src.flipY;
        tex.colorSpace = src.colorSpace;
        tex.wrapS = src.wrapS;
        tex.wrapT = src.wrapT;
        tex.magFilter = src.magFilter;
        tex.minFilter = src.minFilter;
        tex.channel = src.channel;
        done.set(src, tex);
      }
      m.map = tex;
      m.needsUpdate = true;
    }
    return this;
  }

  /** Apply a small shared-surface polish pass without replacing the model's materials. */
  finish(options: { roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number }) {
    if (this.disposed) return this;
    for (const material of this.allMats) {
      if (options.roughness !== undefined) material.roughness = Math.max(material.roughness, options.roughness);
      if (options.metalness !== undefined) material.metalness = options.metalness;
      if (options.emissive !== undefined) material.emissive.set(options.emissive);
      if (options.emissiveIntensity !== undefined) material.emissiveIntensity = options.emissiveIntensity;
      material.needsUpdate = true;
    }
    return this;
  }

  /** Hide the stock weapons and shields parented to the hands, so the game's own can go there. */
  /**
   * Wear parts of another adventurer: this body's meshes matching `part` are hidden and the donor's take their place,
   * bound to this skeleton (the adventurers share one). Hats and helmets ride the head bone.
   */
  graft(donor: ModelTemplate, part: RegExp, tint = 0xffffff) {
    if (this.disposed) return this;
    this.templateRefs.push(donor);
    acquireRef(users, donor);
    const bones = new Map<string, THREE.Bone>();
    let host: THREE.Object3D | undefined;
    this.root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) host ??= m.parent ?? undefined;
      if (m.isMesh && part.test(o.name)) o.visible = false;
    });
    const src = cloneSkinned(donor.scene);
    const sourceSkeletons = new Set<THREE.Skeleton>();
    src.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh) sourceSkeletons.add(mesh.skeleton);
    });
    src.updateMatrixWorld(true);
    const take: THREE.Mesh[] = [];
    src.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && part.test(o.name)) take.push(o as THREE.Mesh);
    });
    const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    for (const m of take) {
      const sm = m as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) {
        const mine = sm.skeleton.bones.map((b) => bones.get(b.name));
        if (mine.some((b) => !b) || !host) continue;
        host.add(sm);
        let shared: THREE.Skeleton | undefined;
        let bind: THREE.Matrix4 | undefined;
        for (const skeleton of this.skeletons) {
          if (!sameBones(mine as THREE.Bone[], skeleton.bones)) continue;
          const folded = foldBind(skeleton.boneInverses, sm.skeleton.boneInverses, sm.bindMatrix, usedBones(sm.geometry));
          if (!folded) continue;
          shared = skeleton;
          bind = folded;
          break;
        }
        const skeleton = shared ?? new THREE.Skeleton(mine as THREE.Bone[], sm.skeleton.boneInverses);
        if (!shared) this.skeletons.add(skeleton);
        sm.bind(skeleton, bind ?? sm.bindMatrix);
      } else {
        const to = m.parent && bones.get(m.parent.name);
        if (!to) continue;
        to.add(m);
      }
      const from = m.material as THREE.MeshStandardMaterial;
      let mat = own.get(from);
      if (!mat) {
        mat = from.clone();
        mat.color.multiply(new THREE.Color(tint));
        if (!mat.roughnessMap) mat.roughness = Math.max(mat.roughness, 0.85);
        own.set(from, mat);
        this.allMats.push(mat);
        this.mats.push(mat);
        this.worn.add(mat);
      }
      m.material = mat;
      m.visible = true;
    }
    for (const skeleton of sourceSkeletons) skeleton.dispose();
    return this;
  }

  emptyHands() {
    for (const h of [this.handR, this.handL]) for (const c of h?.children ?? []) c.visible = false;
    return this;
  }

  /** See-through, for spirits. */
  fade(opacity: number) {
    this.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m) return;
      m.transparent = true;
      m.opacity = opacity;
      m.depthWrite = false;
      (o as THREE.Mesh).castShadow = false;
    });
    return this;
  }

  /** Monster features fixed to the head: pointed `ears` and/or glowing `eyes` of the given colours. */
  monster(ears?: number, eyes?: number) {
    let skull: THREE.Object3D | undefined;
    this.root.traverse((o) => {
      if (/_Head$/.test(o.name)) skull = o;
    });
    if (!skull || !this.head) return this;
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(skull);
    const c = box.getCenter(new THREE.Vector3());
    const d = box.getSize(new THREE.Vector3());
    const fix = (m: THREE.Mesh) => {
      this.root.add(m);
      m.updateMatrixWorld(true);
      this.head!.attach(m);
    };
    for (const side of [-1, 1]) {
      if (ears !== undefined) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(d.x * 0.11, d.y * 0.6, 5), new THREE.MeshStandardMaterial({ color: ears, roughness: 0.9 }));
        this.ownMesh(ear);
        ear.position.set(c.x + side * d.x * 0.52, c.y + d.y * 0.02, c.z);
        ear.rotation.z = -side * 1.15;
        ear.scale.z = 0.45;
        ear.castShadow = true;
        fix(ear);
      }
      if (eyes !== undefined) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(d.x * 0.07, 8, 6), new THREE.MeshBasicMaterial({ color: eyes }));
        this.ownMesh(eye);
        eye.position.set(c.x + side * d.x * 0.2, c.y - d.y * 0.02, c.z + d.z * 0.47);
        fix(eye);
      }
    }
    return this;
  }

  /** A gold crown on the skull, with a soft glow. */
  crown(color: number, glow: number) {
    let skull: THREE.Object3D | undefined;
    this.root.traverse((o) => {
      if (/_Head$/.test(o.name)) skull = o;
      if (/_Helmet$/.test(o.name)) o.visible = false;
    });
    if (!skull || !this.head) return this;
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(skull);
    const c = box.getCenter(new THREE.Vector3());
    const d = box.getSize(new THREE.Vector3());
    const r = Math.max(d.x, d.z) * 0.4;
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, emissive: glow, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.4 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.94, d.y * 0.16, 12, 1, true), mat);
    this.ownMesh(band);
    mat.side = THREE.DoubleSide;
    g.add(band);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(r * 0.16, d.y * (i % 2 ? 0.22 : 0.36), 4), mat);
      this.ownedGeometries.add(spike.geometry);
      spike.position.set(Math.sin(a) * r, d.y * (i % 2 ? 0.17 : 0.24), Math.cos(a) * r);
      g.add(spike);
    }
    g.position.set(c.x, c.y - d.y * 0.02, c.z);
    g.traverse((o) => (o.castShadow = true));
    this.root.add(g);
    g.updateMatrixWorld(true);
    this.head.attach(g);
    return this;
  }

  /**
   * Rigid dress modelled against this rig's bind pose (scripts/boss01): each node of the kit named
   * `<piece>__<bone>` is parented to that bone and moves with it. Call before the first pose.
   * `hide` drops stock parts the dress replaces.
   */
  regalia(kit: ModelTemplate, hide?: RegExp) {
    if (hide) this.root.traverse((o) => { if (hide.test(o.name)) o.visible = false; });
    acquireRef(users, kit);
    this.templateRefs.push(kit);
    this.root.updateMatrixWorld(true);
    const pieces: THREE.Object3D[] = [];
    kit.scene.traverse((o) => { if (o.name.includes("__")) pieces.push(o); });
    for (const src of pieces) {
      const bone = this.root.getObjectByName(src.name.split("__")[1]);
      if (!bone) continue;
      const piece = src.clone(true);
      piece.traverse((o) => { o.castShadow = true; });
      this.root.add(piece);
      piece.updateMatrixWorld(true);
      bone.attach(piece);
    }
    return this;
  }

  /** Fit the model's bind-pose height to `h` metres. */
  fit(h: number) {
    this.root.scale.setScalar(1);
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    this.root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.skeleton.update();
      m.computeBoundingBox();
      box.union(m.boundingBox!.clone().applyMatrix4(m.matrixWorld));
    });
    const y = box.max.y - Math.min(0, box.min.y);
    if (y > 0 && Number.isFinite(y)) this.root.scale.setScalar(h / y);
    return this;
  }

  has(name: string) {
    return this.tpl.clips.has(name);
  }

  node(name: string) {
    return this.root.getObjectByName(name);
  }

  duration(name: string) {
    return this.tpl.clips.get(name)?.duration ?? 1;
  }

  private action(name: string) {
    let a = this.actions.get(name);
    if (!a) {
      const clip = this.tpl.clips.get(name);
      if (!clip) return null;
      a = this.mixer.clipAction(clip);
      a.play();
      a.setEffectiveWeight(0);
      this.actions.set(name, a);
    }
    return a;
  }

  /** `at` undefined: loop at `rate`. Otherwise hold the clip at that fraction of its length. */
  pose(name: string, dt: number, at?: number, rate = 1, fade = 8) {
    const a = this.action(name);
    if (!a) return;
    if (this.current !== name) {
      this.current = name;
      if (at === undefined) a.time = 0;
    }
    if (at === undefined) a.timeScale = rate;
    else {
      a.timeScale = 0;
      a.time = Math.min(0.999, Math.max(0, at)) * a.getClip().duration;
    }
    const k = Math.min(1, dt * fade);
    for (const [n, x] of this.actions) {
      const w = x.getEffectiveWeight();
      const goal = n === name ? 1 : 0, next = w + (goal - w) * k;
      // a fade never quite arrives, and the mixer works out every clip with any weight at all
      x.setEffectiveWeight(Math.abs(goal - next) < 0.002 ? goal : next);
    }
    this.mixer.update(dt);
    if (this.head && this.headScale !== 1) this.head.scale.setScalar(this.headScale);
  }

  private struckPaint: StruckPaint | null = null;
  /** The light of a blow, 0..1 (see StruckPaint). */
  flash(k: number, tint?: number, gain?: number) {
    if (k > 0 || this.struckPaint) (this.struckPaint ??= new StruckPaint(this.mats)).set(k, tint, gain);
  }

  private ownMesh(mesh: THREE.Mesh) {
    this.ownedGeometries.add(mesh.geometry);
    this.ownedMaterials.add(mesh.material as THREE.Material);
  }

  ownGeometry(root: THREE.Object3D) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) this.ownedGeometries.add(mesh.geometry);
    });
    return this;
  }

  dispose(defer?: DisposeLater) {
    if (this.disposed) return;
    this.disposed = true;
    const dispose = (resource: { dispose: () => void }) => defer ? defer(resource) : resource.dispose();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    for (const skeleton of this.skeletons) dispose(skeleton);
    for (const material of new Set([...this.allMats, ...this.ownedMaterials])) dispose(material);
    for (const texture of this.ownedTextures) dispose(texture);
    for (const geometry of this.ownedGeometries) dispose(geometry);
    for (const template of this.templateRefs) releaseRef(users, template);
    this.templateRefs = [];
    this.actions.clear();
    this.skeletons.clear();
    this.ownedMaterials.clear();
    this.ownedTextures.clear();
    this.ownedGeometries.clear();
  }
}

function sameBones(a: THREE.Bone[], b: THREE.Bone[]) {
  return a.length === b.length && a.every((bone, i) => bone === b[i]);
}

/** The adventurer bodies share one rig; the knight file carries the clips for all of them. */
export const ADV = {
  knight: "/models/adv_knight.glb",
  rogue: "/models/adv_rogue.glb",
  hooded: "/models/adv_rogue_hooded.glb",
  barbarian: "/models/adv_barbarian.glb",
  mage: "/models/adv_mage.glb",
};
export const ADV_ANIMS = ADV.knight;
export const ADV_HEIGHT = 1.72;
export const ADV_HEAD = 0.58;

/** Resolves once both the body and the shared clips are in; `make` is skipped if `alive` says the owner has moved on. */
export function loadAdventurer(url: string): Promise<[ModelTemplate, ModelTemplate]> {
  // N-02: the adv_knight.clips.json sidecar (hit windows, trails, steps). A missing
  // or bad file is ignored by loadClips and today's fallback timing stays in place.
  void loadClips("/models/adv_knight.clips.json");
  return Promise.all([loadModel(url), loadModel(ADV_ANIMS)]);
}

const HEADS: Record<string, string> = { tied: ADV.rogue, short: ADV.knight, long: ADV.barbarian, bald: ADV.mage };
type Worn = Partial<Record<"head" | "chest" | "hands" | "legs" | "feet", string>>;

/** A player's modelled body: the chest piece picks the body, other armour is grafted on, then the creator's colours go over it. */
export function dressAdventurer(body: number, col: { skin: number; hair: number; coat: number; hairStyle?: string }, worn: Worn): Promise<ModelActor> {
  const chest = worn.chest;
  const kit = (st: string | undefined) => (st === "leather" ? ADV.hooded : st === "hound" ? ADV.barbarian : st ? ADV.knight : "");
  const limbs: [string, RegExp, string | undefined][] = [
    [kit(worn.head), /_(Helmet|Hat|Head_Hooded)$/, worn.head],
    [kit(worn.hands), /_Arm(Left|Right)$/, worn.hands],
    [kit(worn.legs ?? worn.feet), /_Leg(Left|Right)$/, worn.legs ?? worn.feet],
  ];
  const url = kit(chest) || [ADV.rogue, ADV.hooded, ADV.barbarian][body] || ADV.hooded;
  // the hair style picks the bare head; a hood (worn, or the hooded body's own) keeps its head
  const hooded = worn.head === "leather" || (!worn.head && url === ADV.hooded);
  const head = (!hooded && col.hairStyle && HEADS[col.hairStyle]) || "";
  limbs.push([head, /_Head(_Hooded)?$/, undefined]);
  return Promise.all([loadAdventurer(url), ...limbs.map(([u]) => (u && u !== url ? loadModel(u) : Promise.resolve<ModelTemplate | null>(null)))] as const).then(([[tpl, anim], ...donors]) => {
    const a = new ModelActor(tpl, 1.78 / ADV_HEIGHT, ADV_HEAD, chest === "bk" ? 0x6a6470 : 0xd8d0c4, anim).emptyHands();
    a.root.traverse((o) => {
      if (/_(Helmet|Hat)$/.test(o.name)) o.visible = !!worn.head && kit(worn.head) === url;
    });
    limbs.forEach(([u, part, st], i) => {
      const d = donors[i];
      // a hood replaces the whole head; a hat or helmet sits on it
      if (d) a.graft(d, u === ADV.hooded && i === 0 ? /_Head(_Hooded)?$/ : part, st === "bk" ? 0x6a6470 : 0xd8d0c4);
    });
    if (lowTier()) mergeSkinnedParts(a); // PERF-03: one draw call per material on Low
    return a.recolour({ skin: col.skin, hair: col.hairStyle === "bald" && !hooded ? col.skin : col.hair, coat: chest ? undefined : col.coat });
  });
}

type HumanLike = { move: number; action: string; at: number; block: boolean; armed: boolean };

/** Drives a modelled adventurer from the same pose inputs the code-built human takes. */
export function poseAdventurer(a: ModelActor, p: HumanLike, dt: number) {
  const at = Math.min(1, Math.max(0, p.at));
  switch (p.action) {
    case "light1": return a.pose(p.armed ? "1H_Melee_Attack_Slice_Diagonal" : "Unarmed_Melee_Attack_Punch_A", dt, 0.12 + at * 0.6, 1, 26);
    case "light2": return a.pose(p.armed ? "1H_Melee_Attack_Slice_Horizontal" : "Unarmed_Melee_Attack_Punch_B", dt, 0.12 + at * 0.6, 1, 26);
    case "light3":
    case "thrust": return a.pose(p.armed ? "1H_Melee_Attack_Stab" : "Unarmed_Melee_Attack_Punch_A", dt, 0.1 + at * 0.65, 1, 26);
    case "charge":
    case "windup": return a.pose("2H_Melee_Attack_Chop", dt, Math.min(0.3, at * 0.3), 1, 14);
    case "heavy": return a.pose("2H_Melee_Attack_Chop", dt, 0.2 + at * 0.6, 1, 26);
    case "hammer":
    case "gather": return a.pose("1H_Melee_Attack_Chop", dt, 0.15 + ((at * 3) % 1) * 0.55, 1, 16);
    case "cast": return a.pose("Spellcast_Shoot", dt, at * 0.8, 1, 16);
    case "hurt": return a.pose("Hit_A", dt, at * 0.8, 1, 24);
    case "dodge": return a.pose("Dodge_Forward", dt, at * 0.9, 1, 26);
    case "dead": return a.pose("Death_A", dt, Math.min(1, p.at / a.duration("Death_A")), 1, 20);
    case "talk": return a.pose("Interact", dt, undefined, 0.6, 6);
    case "cheer": return a.pose("Cheer", dt, undefined, 1, 8);
    case "sit": return a.pose("Sit_Floor_Idle", dt, undefined, 1, 6);
  }
  if (p.block) return a.pose("Blocking", dt, undefined, 1, 14);
  if (p.move > 1.15) return a.pose("Running_A", dt, undefined, p.move / 1.45);
  if (p.move > 0.08) return a.pose("Walking_A", dt, undefined, Math.max(0.5, p.move * 1.25));
  a.pose("Idle", dt, undefined, 1, 6);
}

/**
 * MESHY-21 — the player hero: the Meshy low-poly archer (Blender-decimated
 * 8,088 → 4,043 tris, one 2048 px KTX2 texture, 1 skin, 11 Mixamo clips). It is a fully dressed
 * survival-game protagonist — hooded tunic, quiver, bracers, boots — where the
 * local player used to be a code-built body and remote players a KayKit
 * adventurer. Its own clips are the animation source: never KayKit clips,
 * poseAdventurer or armour grafting (a different rig; see meshy19.ts).
 * Armour keeps its stats and its held-weapon/shield visuals; the body itself
 * does not re-dress per armour piece, which no Meshy rig supports.
 */
export const MESHY_PLAYER_URL = "/models/shared_player_archer_a.glb";
export const MESHY_PLAYER_HEIGHT = 1.78;

/** Load the hero body. Callers fall back to the procedural / KayKit body when this rejects. */
export function loadMeshyPlayer(): Promise<ModelTemplate> {
  return loadModel(MESHY_PLAYER_URL);
}

/**
 * Build the hero actor from a loaded template: fitted to the game's player
 * height, with the Mixamo hand bones exposed as the hand slots so held gear
 * follows them (the GLB carries no handslot nodes of its own). The head keeps
 * its designed proportions: no 0.58 shrink, which is a KayKit correction.
 */
export function makeMeshyPlayer(tpl: ModelTemplate): ModelActor {
  const a = new ModelActor(tpl, 1);
  a.meshy = true;
  a.fit(MESHY_PLAYER_HEIGHT);
  a.handR = a.root.getObjectByName("mixamorig:RightHand") ?? a.handR;
  a.handL = a.root.getObjectByName("mixamorig:LeftHand") ?? a.handL;
  return a;
}

/**
 * Drives the Meshy hero from the same pose inputs the code-built human takes.
 * Every branch resolves to a clip the archer actually carries, so the mixer
 * never stalls on a missing clip (pose() returns early without updating when
 * the clip is absent). States with no Meshy equivalent map to the nearest
 * carried clip: hurt and block hold a short idle, cast draws the bow, dodge
 * scrubs the run, sit and talk rest on the long idle.
 */
export function poseMeshyPlayer(a: ModelActor, p: HumanLike, dt: number) {
  const at = Math.min(1, Math.max(0, p.at));
  switch (p.action) {
    case "light1": return a.pose("Right_Hand_Sword_Slash", dt, 0.1 + at * 0.6, 1, 26);
    case "light2": return a.pose("Left_Slash", dt, 0.1 + at * 0.6, 1, 26);
    case "light3":
    case "thrust": return a.pose("Double_Combo_Attack", dt, 0.1 + at * 0.6, 1, 26);
    case "charge":
    case "windup": return a.pose("Double_Combo_Attack", dt, Math.min(0.3, at * 0.3), 1, 14);
    case "heavy": return a.pose("Double_Combo_Attack", dt, 0.2 + at * 0.6, 1, 26);
    case "hammer":
    case "gather": return a.pose("Right_Hand_Sword_Slash", dt, 0.15 + ((at * 3) % 1) * 0.55, 1, 16);
    case "cast": return a.pose("Draw_and_Shoot_from_Back", dt, at * 0.8, 1, 16);
    case "hurt": return a.pose("Idle_11", dt, at * 0.8, 1, 24);
    case "dodge": return a.pose("Running", dt, at * 0.9, 1, 26);
    case "dead": return a.pose("Dead", dt, Math.min(1, p.at / a.duration("Dead")), 1, 20);
    case "talk": return a.pose("Idle_6", dt, undefined, 0.6, 6);
    case "cheer": return a.pose("Idle_11", dt, undefined, 1, 8);
    case "sit": return a.pose("Idle_6", dt, undefined, 0.6, 6);
  }
  if (p.block) return a.pose("Idle_11", dt, undefined, 1, 14);
  if (p.move > 1.15) return a.pose("Running", dt, undefined, p.move / 1.45);
  if (p.move > 0.08) return a.pose("Walking", dt, undefined, Math.max(0.5, p.move * 1.25));
  a.pose("Idle_6", dt, undefined, 1, 6);
}
