import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { ModelTemplate } from "../engine/models";
import { lightByTheWorld } from "../look/selflit.ts";
import { again } from "../engine/again.ts";
import { decoderReady } from "../engine/ktx2.ts";

/**
 * Artwork handover, mobs: the nine Gobkit bodies (CC0). Rigged, with their own clips (Idle, Walk, Run, Attack, Hit, Death,
 * Special; the minion has idle, attack and dead). Their colour atlas is embedded as KTX2, which needs a Basis transcoder
 * even when the GX-B02 atlas flag is off (the loader in engine/models.ts has none), so they load through this one.
 */
export const GOB = {
  boar: "/models/shared_mob_boarhelmspearman_a.glb",
  orc: "/models/shared_mob_orcshieldbearer_a.glb",
  werewolf: "/models/shared_mob_werewolfcaptain_a.glb",
  queen: "/models/shared_mob_wolfqueen_a.glb",
  knight: "/models/shared_mob_bloodironknight_a.glb",
  ghost: "/models/shared_mob_sheetghost_a.glb",
  brute: "/models/shared_mob_stitchedbrute_a.glb",
  mummy: "/models/shared_mob_tombmummy_a.glb",
  minion: "/models/shared_mob_minion_a.glb",
} as const;

/**
 * DRIVE-01: eleven more Gobkit bodies (CC0) from the owner's Drive asset library, as extra looks for foes that already
 * use a Gobkit body. Same rig family and clips as the body they join; nothing else about the foe changes.
 */
export const GOB_MORE = {
  legionary: "/models/shared_mob_orclegionary_a.glb",
  ironguard: "/models/shared_mob_orcironguard_a.glb",
  chainbrute: "/models/shared_mob_orcchainbrute_a.glb",
  grunt: "/models/shared_mob_bloodirongrunt_a.glb",
  halberdier: "/models/shared_mob_bloodironhalberdier_a.glb",
  shieldwall: "/models/shared_mob_bloodironshieldwall_a.glb",
  juggernaut: "/models/shared_mob_bloodironjuggernaut_a.glb",
  butcher: "/models/shared_mob_cleaverbutcher_a.glb",
  minionB: "/models/shared_mob_minion_b_a.glb",
  minionC: "/models/shared_mob_minion_c_a.glb",
  minionD: "/models/shared_mob_minion_d_a.glb",
} as const;

const isGob = (url: string) => url.startsWith("/models/shared_mob_");
export const isGobkit = isGob;

const cache = new Map<string, ModelTemplate>();
const pending = new Map<string, Promise<ModelTemplate>>();
let loader: Promise<GLTFLoader> | null = null;
/** Hears of every try, also of those that fail before a body comes after all: `gobkitTries.onError`. */
export const gobkitTries = new THREE.LoadingManager();

function shared(): Promise<GLTFLoader> {
  if (loader) return loader;
  // capability probe only: which compressed formats this GPU takes. The context is released straight away.
  const canvas = document.createElement("canvas");
  const probe = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "low-power" });
  const ktx2 = decoderReady(new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).setWorkerLimit(1).detectSupport(probe));
  probe.forceContextLoss();
  probe.dispose();
  return (loader = ktx2.then((k) => new GLTFLoader(gobkitTries).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(k)).catch((e) => {
    loader = null; // the next body asks again
    throw e;
  }));
}

export const gobkitReady = (url: string) => cache.get(url);

/** A Gobkit body as a ModelTemplate (cloned per actor by ModelActor). Kept for the session. Its wearer shows a stand-in until it comes, so it is asked for patiently. */
export function loadGobkit(url: string): Promise<ModelTemplate> {
  const hit = pending.get(url);
  if (hit) return hit;
  const p = again(() => shared().then((l) => l.loadAsync(url)))
    .then((g) => {
      lightByTheWorld(g.scene);
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
      });
      const t = { scene: g.scene, clips: new Map(g.animations.map((c) => [c.name, c])) };
      cache.set(url, t);
      return t;
    });
  pending.set(url, p);
  p.catch(() => pending.delete(url));
  return p;
}

/** Scale a Gobkit actor to `height` metres and stand its lowest point on the ground (some are centred on their middle). */
export function groundActor(actor: { fit(h: number): unknown; root: THREE.Object3D }, height: number) {
  actor.fit(height);
  const root = actor.root;
  root.position.y = 0;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    m.skeleton.update();
    m.computeBoundingBox();
    box.union(m.boundingBox!.clone().applyMatrix4(m.matrixWorld));
  });
  if (Number.isFinite(box.min.y)) root.position.y = -box.min.y;
}
