import * as THREE from "three";
import { decoderReady } from "../engine/ktx2.ts";

/**
 * The photographed ground's two texture arrays, and when they are used. Nothing is fetched on Low, the download starts once
 * the world is up, and the painted ground stays until both files are decoded, on the graphics card, and the new shader has
 * compiled. A file that does not arrive leaves the painted ground for good.
 */
export const GROUND_MAPS = { uGrCol: { value: null as THREE.Texture | null }, uGrDat: { value: null as THREE.Texture | null } };
/** The files each level of surface detail takes. The colour is what a sharper set shows; its relief stays at 512, a third of the download. */
export const GROUND_FILES: readonly (readonly string[])[] = [[], ["color_512", "data_512"], ["color_1k", "data_512"]];
type Ground = THREE.Material & { defines?: Record<string, unknown> };
/** every terrain material, and which shape of the shader it takes: 0 a cave floor, 1 a zone with a map, 2 one with tracks too */
const users = new Map<WeakRef<Ground>, number>();
let shown = false, trying = false, wanted = 0, loaded = 0, turn = 0, busy = 0;

/** True when this terrain's program should be the photographed one. The define is part of three's own program key. */
export const isPhotographed = (m: Ground) => trying || m.defines?.GR_PHOTO !== undefined;
export function usesGround(m: Ground, shape: number) {
  users.set(new WeakRef(m), shape);
  if (shown) m.defines = { ...m.defines, GR_PHOTO: shape };
}
/** Files still on their way, for the capture tools. */
export const groundLoading = () => busy;

type Place = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera };
const frame = () => new Promise<void>((done) => (typeof document !== "undefined" && document.hidden ? setTimeout(done, 50) : requestAnimationFrame(() => done())));

async function fetchSet(level: number, renderer: THREE.WebGLRenderer): Promise<THREE.Texture[]> {
  const { KTX2Loader } = await import("three/examples/jsm/loaders/KTX2Loader.js");
  const base = import.meta.env.BASE_URL, loader = await decoderReady(new KTX2Loader().setTranscoderPath(`${base}basis/`).setWorkerLimit(2).detectSupport(renderer));
  try {
    const got = await Promise.allSettled(GROUND_FILES[level].map((file) => loader.loadAsync(`${base}textures/shared_ground_layers_${file}.ktx2`)));
    const maps = got.flatMap((g) => (g.status === "fulfilled" ? [g.value as THREE.Texture] : []));
    if (maps.length < 2) {
      maps.forEach((m) => m.dispose());
      if (level > 1) return await fetchSet(level - 1, renderer); // the plainer photographs before the painted ground
      throw new Error("ground textures did not load");
    }
    for (const t of maps) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      t.name = "ground-layers";
      t.userData.owner = "shared"; // one set for every zone
      t.needsUpdate = true;
    }
    return maps;
  } finally {
    loader.dispose();
  }
}

/** Build the new programs on stand-ins for the terrains, off the frame, so that the swap itself finds them ready. */
async function warm({ renderer, scene, camera }: Place) {
  const mine = new Map([...users].map(([r, shape]) => [r.deref(), shape])), stand = new THREE.Group(), seen = new Set<number>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh, mat = mesh.material as THREE.Material;
    const shape = mesh.isMesh ? mine.get(mat) : undefined;
    if (shape === undefined || seen.has(shape)) return;
    seen.add(shape);
    const twin = Object.assign(Object.create(Object.getPrototypeOf(mat)) as Ground, mat, { _listeners: undefined, defines: { ...(mat as Ground).defines, GR_PHOTO: shape } });
    const m = new THREE.Mesh(mesh.geometry, twin);
    m.receiveShadow = mesh.receiveShadow;
    stand.add(m);
  });
  if (!seen.size) return;
  // the world is drawn into a target, which decides the colour space of the program
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  trying = true;
  const ready = renderer.compileAsync(stand, camera, scene);
  trying = false;
  renderer.setRenderTarget(before);
  await Promise.race([ready, new Promise((done) => setTimeout(done, 8000))]);
  target.dispose();
  return () => stand.children.forEach((m) => ((m as THREE.Mesh).material as THREE.Material).dispose());
}

/** Runs on every change of the settings: a flip between Low and the rest rebuilds a material's defines (engine/surface.ts). */
function show(on: boolean) {
  shown = on;
  for (const [ref, shape] of users) {
    const m = ref.deref();
    if (!m) users.delete(ref);
    else if ((m.defines?.GR_PHOTO !== undefined) !== on) {
      const { GR_PHOTO: _, ...rest } = m.defines ?? {};
      m.defines = on ? { ...rest, GR_PHOTO: shape } : rest;
      m.needsUpdate = true;
    }
  }
}

/** Surface detail from the settings: 0 painted, 1 and 2 photographed at 512 and 1024 px. Safe to call on every change. */
export async function setGroundSurfaces(level: number, place: Place) {
  if (level === wanted) return loaded === level ? show(level > 0) : undefined;
  wanted = level;
  const mine = ++turn;
  if (!level || loaded === level) return show(level > 0);
  busy++;
  try {
    const maps = await fetchSet(level, place.renderer);
    if (mine !== turn) return void maps.forEach((m) => m.dispose());
    for (const m of maps) {
      place.renderer.initTexture(m);
      await frame();
    }
    const old = [GROUND_MAPS.uGrCol.value, GROUND_MAPS.uGrDat.value];
    [GROUND_MAPS.uGrCol.value, GROUND_MAPS.uGrDat.value] = maps;
    loaded = level;
    old.forEach((m) => m?.dispose());
    const done = shown ? undefined : await warm(place);
    if (mine === turn) show(true);
    await frame();
    done?.();
  } catch (e) {
    console.warn("The painted ground stays:", e);
    if (mine === turn) wanted = loaded && shown ? loaded : 0;
  } finally {
    busy--;
  }
}
