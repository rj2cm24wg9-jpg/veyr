import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { decoderReady } from "./ktx2.ts";
import { ADV, ADV_HEIGHT, ModelActor, dressing, holdModels, loadAdventurer, loadModel, poseAdventurer, repaint, warmModel, type ModelTemplate } from "./models.ts";
import type { DisposeLater } from "./dispose.ts";
import { shade, type ClassicBody, type GobKey, type NpcPlan, type Prop } from "../play/npcplan.ts";
import { ff } from "../../ui/flags.ts";
import type { HumanLook } from "./rig.ts";
import { lowTier } from "./lowTier.ts";
import { cullOutOfView, mergeSkinnedParts } from "./partmerge.ts";
import { retargetClip } from "./retarget.ts";
import { clipGroundSpeed, gaitPick, NPC_PACE_REF } from "./gait.ts";

export { gaitPick } from "./gait.ts";

/** Low: shorter triangle lists for a person seen from afar (far-body.ts). Its own file; without it the whole body stays. */
const thinFarBody = (a: ModelActor) => import("./far-body.ts").then((m) => m.thinFarBody(a), () => {});

/**
 * NPC dressing on the KayKit adventurer bodies (CC0). One body per person, a bare head swapped in for the hair
 * style, the stock hats, helmets and capes hidden unless the person wears one, the body proportioned from the
 * person's frame and height, and worn or carried props (beard, hat, apron, satchel, staff...) fitted from
 * measurements of that body. Props merge into at most one mesh per bone, so a dressed NPC costs three draw calls
 * more than a bare one, none on the Low tier (see `detail`).
 */

const URL_OF: Record<ClassicBody, string> = { knight: ADV.knight, rogue: ADV.rogue, hooded: ADV.hooded, barbarian: ADV.barbarian, mage: ADV.mage };
/** Adventurers 2.0 bodies: KTX2 atlas inside the file, Rig_Medium clips in two files beside them */
const URL_2: Record<"druid" | "ranger" | "engineer", string> = { druid: "/models/shared_npc_druid_a.glb", ranger: "/models/shared_npc_ranger_a.glb", engineer: "/models/shared_npc_engineer_a.glb" };
/** Gobkit bodies (CC0), behind the `gobkit` flag: rescaled to metres, KTX2 atlas inside, their own Idle/Walk/Run/Attack/Hit/Death/Special clips */
const URL_G: Record<GobKey, string> = Object.fromEntries((["footman", "captain", "vendor", "militia", "shepherd"] as const).map((k) => [k, `/models/shared_npc_${k}_a.glb`])) as Record<GobKey, string>;
/** the Gobkit people are about 2.5 heads tall; standing them at a full adult height would make giants, so they stand a little under */
export const GOB_HEIGHT = 0.85;
const ANIM_2 = ["/models/shared_npc_anim_general.glb", "/models/shared_npc_anim_move.glb"];

/** One shared material for every prop: colour comes from vertex colours. Never disposed; it is one small object. */
let propMat: THREE.MeshStandardMaterial | null = null;
let glowMat: THREE.MeshStandardMaterial | null = null;
const propMaterial = () => (propMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
const glowMaterial = () => (glowMat ??= new THREE.MeshStandardMaterial({ color: 0xffc27a, emissive: 0xff9a3a, emissiveIntensity: 1.1, roughness: 0.6 }));

// ---------------------------------------------------------------------------------------------------------------
// Adventurers 2.0 loading. These files hold KTX2 textures, so they need a KTX2 loader whatever the ktx2 flag says
// They may also be Meshopt-compressed (EXT_meshopt_compression), like the Meshy NPC bodies.
// (the flag governs the older bodies' optional atlas swap, engine/ktx2.ts). Until the game hands over its renderer,
// or if the transcoder fails, `bodies2()` rejects and the 1.0 body is worn instead.

let renderer: THREE.WebGLRenderer | null = null;
export const setNpcRenderer = (r: THREE.WebGLRenderer) => void (renderer = r);

let loader2: Promise<GLTFLoader> | null = null;
let ktx2Loader: KTX2Loader | null = null;
function bodies2(): Promise<GLTFLoader> {
  if (!renderer) return Promise.reject(new Error("no renderer yet"));
  const r = renderer;
  return (loader2 ??= import("three/examples/jsm/loaders/KTX2Loader.js").then(async ({ KTX2Loader: K }) => {
    ktx2Loader = await decoderReady(new K().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).setWorkerLimit(2).detectSupport(r));
    return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2Loader);
  }).catch((e) => {
    loader2 = null; // the next body asks again
    throw e;
  }));
}
const tpl2 = new Map<string, Promise<ModelTemplate>>();

const line: (() => void)[] = [];
let frame = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
/**
 * A whole village's bodies land together, and each takes milliseconds to put together: `make` runs when its turn comes, a
 * few in a frame (dressing.ms). Where there are no frames (tests) nobody waits.
 */
export function inTurn<T>(make: () => T): Promise<T> {
  if (typeof requestAnimationFrame !== "function") return Promise.resolve().then(make);
  dressing.count++;
  return new Promise<T>((done, fail) => {
    line.push(() => {
      dressing.count--;
      try {
        done(make());
      } catch (e) {
        fail(e);
      }
    });
    if (line.length === 1) next();
  });
}
/** a tab that is hidden, or has just been, draws no frames: the timer goes on without them */
function next() {
  timer = setTimeout(work, document.hidden ? 0 : 250);
  frame = requestAnimationFrame(work);
}
function work() {
  clearTimeout(timer);
  cancelAnimationFrame(frame);
  const end = performance.now() + dressing.ms;
  do {
    line[0]!();
    line.shift();
  } while (line.length && (document.hidden || performance.now() < end));
  if (line.length) next();
}

function body2(url: string) {
  let p = tpl2.get(url);
  if (!p) {
    p = bodies2()
      .then((l) => l.loadAsync(url))
      .then((g) => {
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = true;
          m.receiveShadow = true;
          m.frustumCulled = false;
        });
        const t = { scene: g.scene, clips: new Map(g.animations.map((c) => [c.name, c])) };
        // the donors lend their clips and are never drawn
        const warm = MESHY_DONORS.includes(url) ? null : warmModel(g.scene, false);
        if (!warm) return t;
        dressing.count++;
        return warm.then(() => {
          dressing.count--;
          return t;
        });
      });
    tpl2.set(url, p);
    p.catch(() => tpl2.delete(url));
  }
  return p;
}
let anim2: Promise<ModelTemplate> | null = null;
const clips2 = () =>
  (anim2 ??= Promise.all(ANIM_2.map((u) => new GLTFLoader().loadAsync(u))).then((gs) => ({ scene: new THREE.Group(), clips: new Map(gs.flatMap((g) => g.animations).map((c) => [c.name, c] as const)) })));
const ways = new Map<string, Promise<THREE.Texture>>();
function colourway(body: string, i: number) {
  const key = `${body}${i}`;
  let p = ways.get(key);
  if (!p) {
    p = bodies2().then(() => ktx2Loader!.loadAsync(`${import.meta.env.BASE_URL}textures/shared_atlas_${body}_${"abcd"[i]}.ktx2`));
    ways.set(key, p);
    p.catch(() => ways.delete(key));
  }
  return p;
}

export type NpcPose = { move: number; action: string; at: number; block: boolean; armed: boolean };
export type Dressed = { actor: ModelActor; pose: (p: NpcPose, dt: number) => void; dispose: (defer?: DisposeLater) => void };

/** Rig_Medium has no 1H attack or cheer clips: the nearest gesture stands in */
function poseMedium(a: ModelActor, alt: number, p: NpcPose, dt: number) {
  switch (p.action) {
    case "talk": return a.pose("Interact", dt, undefined, 0.6, 6);
    case "cheer": return a.pose("Interact", dt, undefined, 1.5, 8);
    case "hammer": return a.pose("Use_Item", dt, undefined, 1.3, 16);
    case "gather": return a.pose("PickUp", dt, undefined, 0.8, 10);
    case "sweep": return a.pose("Use_Item", dt, undefined, 0.7, 10);
  }
  if (p.move > 1.15) return a.pose("Running_A", dt, undefined, p.move / 1.45);
  if (p.move > 0.08) return a.pose(alt % 2 ? "Walking_B" : "Walking_A", dt, undefined, Math.max(0.5, p.move * 1.25));
  a.pose(alt % 3 === 0 ? "Idle_B" : "Idle_A", dt, undefined, 1, 6);
}

const HIDDEN_STOCK = /_(Hat|BearHat|BearPelt|Backpack|Goggles|Quiver|Helmet|Cape)$/;

/**
 * `detail` 0 (Low): the 1.0 body in the person's own colours (a 256x128 copy of the atlas each, no extra draw
 * call), proportions, head swap, hidden stock pieces and the head props only; no torso props. `detail` 1: the 2.0 body where the plan has one, and everything.
 */
export function dressNpc(plan: NpcPlan, look: HumanLook, detail: 0 | 1): Promise<Dressed> {
  // flag `gobkit`: a Gobkit body where the renderer can decode its atlas; any failure falls through to the KayKit bodies
  if (detail > 0 && renderer && ff("gobkit")) {
    return body2(URL_G[plan.gob]).then((body) => inTurn(() => dressG(plan, body))).catch((e) => {
      console.error("gobkit body failed, wearing the KayKit body:", plan.gob, e);
      return dressNpcKayKit(plan, look, detail);
    });
  }
  return dressNpcKayKit(plan, look, detail);
}

function dressNpcKayKit(plan: NpcPlan, look: HumanLook, detail: 0 | 1): Promise<Dressed> {
  const two = detail > 0 && renderer && plan.body in URL_2 ? (plan.body as keyof typeof URL_2) : null;
  const dress = two
    ? Promise.all([body2(URL_2[two]), clips2(), colourway(two, plan.colourway)]).then(([body, anim, way]) => inTurn(() => dress2(plan, look, two, body, anim, way)))
    : dress1(plan, look, detail);
  // a failed 2.0 load (no transcoder, offline) still gets a person: the 1.0 body
  return two ? dress.catch(() => dress1(plan, look, detail)) : dress;
}

function stockVisibility(a: ModelActor, plan: NpcPlan) {
  a.root.traverse((o) => {
    if (!HIDDEN_STOCK.test(o.name)) return;
    const part = /_([A-Za-z]+)$/.exec(o.name)![1];
    o.visible = part === "Helmet" ? plan.stock.helmet : part === "Cape" ? plan.stock.cape : (plan.stock.extras as string[]).includes(part);
  });
}

/** Rig_Medium clips are named differently from Gobkit's seven: Idle, Walk, Run, Attack, Hit, Death, Special */
function poseGob(a: ModelActor, p: NpcPose, dt: number) {
  switch (p.action) {
    case "talk": return a.pose("Special", dt, undefined, 0.6, 6);
    case "cheer": return a.pose("Special", dt, undefined, 1.4, 8);
    case "hammer": return a.pose("Attack", dt, undefined, 1.1, 16);
    case "gather":
    case "sweep": return a.pose("Special", dt, undefined, 0.8, 10);
  }
  if (p.move > 1.15) return a.pose("Run", dt, undefined, p.move / 1.45);
  if (p.move > 0.08) return a.pose("Walk", dt, undefined, Math.max(0.5, p.move * 1.25));
  a.pose("Idle", dt, undefined, 1, 6);
}

/** A Gobkit body as it ships: its own face, outfit and held props are part of the mesh, so there is nothing to dress. */
function dressG(plan: NpcPlan, body: ModelTemplate): Dressed {
  const a = new ModelActor(body, 1);
  a.fit(plan.height * GOB_HEIGHT);
  a.root.scale.x *= plan.width;
  a.root.scale.z *= plan.depth;
  return { actor: a, pose: (p, dt) => poseGob(a, p, dt), dispose: () => {} };
}

/** Clip names on a Meshy NPC's own rig. `walk` is required; optional clips improve standing and actions. */
export type MeshyClips = { walk: string; run?: string; idle?: string; greet?: string; talk?: string };

const MESHY_DONORS = ["/models/shared_player_archer_a.glb", "/models/shared_npc_anim_talk.glb"];
const retargetedMeshyClips = new Map<string, Promise<THREE.AnimationClip | undefined>>();
const meshGaitSpeeds = new Map<string, Promise<{ walk: number; run?: number }>>();

function retargetedMeshyClip(url: string, name: string, body: ModelTemplate): Promise<THREE.AnimationClip | undefined> {
  const key = `${url}\0${name}`;
  let pending = retargetedMeshyClips.get(key);
  if (!pending) {
    pending = (async () => {
      for (const donorUrl of MESHY_DONORS) {
        try {
          const donor = await body2(donorUrl);
          const clip = donor.clips.get(name);
          if (clip) return await inTurn(() => retargetClip(donor.scene, clip, body.scene, { name }));
        } catch {
          continue;
        }
      }
      return undefined;
    })();
    retargetedMeshyClips.set(key, pending);
  }
  return pending;
}

function meshGaitSpeed(url: string, body: ModelTemplate, names: MeshyClips, clips: Map<string, THREE.AnimationClip>) {
  let pending = meshGaitSpeeds.get(url);
  if (!pending) {
    pending = inTurn(() => {
      const walk = clips.get(names.walk);
      if (!walk) return { walk: 0 };
      const run = names.run ? clips.get(names.run) : undefined;
      return {
        walk: clipGroundSpeed(body.scene, walk),
        run: run ? clipGroundSpeed(body.scene, run) : undefined,
      };
    }).catch(() => ({ walk: 0 }));
    meshGaitSpeeds.set(url, pending);
  }
  return pending;
}

/**
 * A Meshy NPC body (MESHY-NPC-02) keeps its own rig while missing clips are retargeted from shared donors.
 */
export function dressMeshy(url: string, height: number, clips: MeshyClips): Promise<Dressed> {
  return body2(url).then(async (body) => {
    const requested = new Set([clips.walk, clips.run, clips.idle, clips.greet, clips.talk].filter((name): name is string => !!name));
    const extra = new Map<string, THREE.AnimationClip>();
    await Promise.all([...requested].map(async (name) => {
      if (body.clips.has(name)) return;
      const clip = await retargetedMeshyClip(url, name, body);
      if (clip) extra.set(name, clip);
    }));
    const template = { scene: body.scene, clips: new Map([...body.clips, ...extra]) };
    const animationNames: MeshyClips = {
      walk: clips.walk,
      run: clips.run && template.clips.has(clips.run) ? clips.run : undefined,
      idle: clips.idle && template.clips.has(clips.idle) ? clips.idle : undefined,
      greet: clips.greet && template.clips.has(clips.greet) ? clips.greet : undefined,
      talk: clips.talk && template.clips.has(clips.talk) ? clips.talk : undefined,
    };
    const rootSpeeds = await meshGaitSpeed(url, body, animationNames, template.clips);
    const a = await inTurn(() => {
      const made = new ModelActor(template, 1);
      made.fit(height);
      if (lowTier()) cullOutOfView(made);
      return made;
    });
    if (lowTier()) await thinFarBody(a);
    const fitScale = a.root.scale.y;
    const walkV = rootSpeeds.walk * fitScale;
    const runV = rootSpeeds.run === undefined ? undefined : rootSpeeds.run * fitScale;
    const stand = (dt: number) => a.pose(animationNames.walk, dt, 0, 1, 6);
    let lastAction = "";
    let talkElapsed = 0;
    const pose = (p: NpcPose, dt: number) => {
      if (p.action === "talk") {
        if (lastAction !== "talk") talkElapsed = 0;
        else talkElapsed += dt;
        lastAction = "talk";
        if (animationNames.talk) {
          if (animationNames.greet && talkElapsed < a.duration(animationNames.greet)) {
            return a.pose(animationNames.greet, dt, talkElapsed / a.duration(animationNames.greet));
          }
          return a.pose(animationNames.talk, dt, undefined, 1);
        }
        return animationNames.idle ? a.pose(animationNames.idle, dt, undefined, 1, 6) : stand(dt);
      }
      lastAction = p.action;
      switch (p.action) {
        case "cheer": return animationNames.greet ? a.pose(animationNames.greet, dt, undefined, 0.6, 6) : animationNames.idle ? a.pose(animationNames.idle, dt, undefined, 0.6, 6) : stand(dt);
        case "hammer":
        case "gather":
        case "sweep": return animationNames.idle ? a.pose(animationNames.idle, dt, undefined, 0.8, 10) : stand(dt);
      }
      if (p.move > 0.08) {
        const gait = gaitPick(p.move * NPC_PACE_REF, walkV, runV);
        const name = gait.clip === "run" ? animationNames.run! : animationNames.walk;
        return a.pose(name, dt, undefined, gait.rate);
      }
      if (animationNames.idle) a.pose(animationNames.idle, dt, undefined, 1, 6);
      else stand(dt);
    };
    return { actor: a, pose, dispose: () => {} };
  });
}

function dress2(plan: NpcPlan, look: HumanLook, key: keyof typeof URL_2, body: ModelTemplate, anim: ModelTemplate, way: THREE.Texture): Dressed {
  // a gentle pull toward the person's coat, so two people in one colourway still differ
  const ch = (v: number) => Math.round((255 + v * 1.6) / 2.6);
  const tint = (ch((look.coat >> 16) & 255) << 16) | (ch((look.coat >> 8) & 255) << 8) | ch(look.coat & 255);
  const a = new ModelActor(body, 1, plan.headScale, tint, anim).emptyHands();
  a.fit(plan.height);
  a.root.scale.x *= plan.width;
  a.root.scale.z *= plan.depth;
  a.node("head")?.scale.setScalar(plan.headScale);
  stockVisibility(a, plan);
  // swap the colourway: the file's own atlas has the same layout, so the UVs hold
  a.root.traverse((o) => {
    const m = o as THREE.Mesh;
    const mat = m.isMesh ? (m.material as THREE.MeshStandardMaterial) : null;
    if (!mat?.map || mat.map === way) return;
    const from = mat.map;
    way.magFilter = from.magFilter;
    way.minFilter = way.mipmaps.length > 1 ? from.minFilter : THREE.LinearFilter;
    way.wrapS = from.wrapS;
    way.wrapT = from.wrapT;
    mat.map = way;
    mat.needsUpdate = true;
  });
  const owned: THREE.BufferGeometry[] = [];
  fit(a, plan, 1, owned);
  const alt = plan.colourway + plan.props.length;
  void key;
  return { actor: a, pose: (p, dt) => poseMedium(a, alt, p, dt), dispose: (defer) => owned.forEach((g) => (defer ? defer(g) : g.dispose())) };
}

function dress1(plan: NpcPlan, look: HumanLook, detail: 0 | 1): Promise<Dressed> {
  const url = URL_OF[plan.lowBody];
  const donorUrl = plan.head ? URL_OF[plan.head] : "";
  return Promise.all([loadAdventurer(url), donorUrl && donorUrl !== url ? loadModel(donorUrl) : Promise.resolve<ModelTemplate | null>(null)]).then(async ([[body, anim], donor]) => {
    const worn = donor ? [body, donor] : [body];
    const release = holdModels(anim, ...worn);
    try {
      const pixels = await atlasPixels(worn);
      const dressed = await inTurn(() => putOn(plan, look, detail, body, anim, donor, pixels));
      if (lowTier()) await thinFarBody(dressed.actor);
      return dressed;
    } finally {
      release();
    }
  });
}

function putOn(plan: NpcPlan, look: HumanLook, detail: 0 | 1, body: ModelTemplate, anim: ModelTemplate, donor: ModelTemplate | null, pixels: Map<THREE.Texture, THREE.Texture>): Dressed {
  const tall = plan.height / ADV_HEIGHT;
  const a = new ModelActor(body, tall, plan.headScale, 0xe0d8cc, anim).emptyHands();
  a.root.scale.set(tall * plan.width, tall, tall * plan.depth);
  // props are measured on the head as it will be worn, already shrunk (ModelActor.pose keeps it at this scale)
  a.node("head")?.scale.setScalar(plan.headScale);
  if (donor) a.graft(donor, /_Head$/, 0xe0d8cc);
  stockVisibility(a, plan);
  const owned: THREE.BufferGeometry[] = [];
  const textures: THREE.Texture[] = [];
  paint(a, look, textures, pixels);
  fit(a, plan, detail, owned);
  if (lowTier()) {
    mergeSkinnedParts(a);
    cullOutOfView(a);
  }
  return {
    actor: a,
    pose: (p: NpcPose, dt: number) => poseAdventurer(a, p, dt),
    dispose: (defer?: DisposeLater) => {
      const dispose = (r: { dispose: () => void }) => (defer ? defer(r) : r.dispose());
      for (const g of owned) dispose(g);
      for (const t of textures) dispose(t);
    },
  };
}

/** The drawable image of each compressed (KTX2) atlas on the body: those have no pixels of their own to repaint. */
async function atlasPixels(bodies: ModelTemplate[]) {
  const out = new Map<THREE.Texture, THREE.Texture>();
  const packed = new Set<THREE.Texture>();
  for (const { scene } of bodies) scene.traverse((o) => {
    const map = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map;
    if (map?.userData.embedded) packed.add(map);
  });
  // an image that will not decode leaves that body in its stock colours, never without a body
  await Promise.all([...packed].map((t) => (t.userData.embedded as () => Promise<THREE.Texture>)().then((e) => void out.set(t, e), () => {})));
  return out;
}

/** the same hue, light enough to read as cloth in shade */
function readable(hex: number) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  const k = Math.max(1, 118 / (r * 0.3 + g * 0.59 + b * 0.11 || 1));
  const f = (v: number) => Math.min(255, Math.round(v * k));
  return (f(r) << 16) | (f(g) << 8) | f(b);
}

/** The size an atlas is painted at, and each one at that size: read back once, however many people wear it. */
const AW = 256, AH = 128;
const small = new WeakMap<THREE.Texture, ImageData>();
function atCopySize(atlas: THREE.Texture, img: CanvasImageSource) {
  let d = small.get(atlas);
  if (!d) {
    const cv = document.createElement("canvas");
    cv.width = AW;
    cv.height = AH;
    const g = cv.getContext("2d")!;
    g.drawImage(img, 0, 0, AW, AH);
    small.set(atlas, (d = g.getImageData(0, 0, AW, AH)));
  }
  return new ImageData(new Uint8ClampedArray(d.data), AW, AH);
}

/**
 * Repaint the atlas swatches for skin, hair and the two cloth colours, on a small copy of the atlas (the swatches
 * are flat gradients, so 256 px holds them). The actor's own materials get the copy; the shared atlas is untouched.
 */
function paint(a: ModelActor, look: HumanLook, out: THREE.Texture[], pixels: Map<THREE.Texture, THREE.Texture>) {
  const jobs: [number, number, number][] = [[0, 0, look.skin], [1, 0, look.hair]];
  // armour and robes keep their steel and linen: a cloth colour only goes on the swatches that have one
  const coat = readable(look.coat), legs = readable(look.trousers);
  jobs.push([0, 1, coat], [1, 1, coat], [2, 2, coat]);
  // the red leather every stock body shares: left alone it made half the village look like one man
  jobs.push([6, 0, legs], [5, 1, legs]);
  const done = new Map<THREE.Texture, THREE.Texture>();
  a.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    const src = mat.map;
    if (!src) return;
    let tex = done.get(src);
    if (!tex) {
      const plain = src.userData.embedded ? pixels.get(src) : src;
      const img = plain?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
      if (!plain || !img || !img.width) return;
      const cv = document.createElement("canvas");
      cv.width = AW;
      cv.height = AH;
      const g = cv.getContext("2d", { willReadFrequently: true }); // pixels in, straight out to a texture: no use for the graphics card between
      if (!g) return;
      try {
        const d = atCopySize(plain, img);
        repaint(d.data, AW, AW / 8, AH / 4, jobs);
        g.putImageData(d, 0, 0);
      } catch {
        return;
      }
      tex = new THREE.CanvasTexture(cv);
      tex.flipY = plain.flipY;
      tex.colorSpace = src.colorSpace;
      tex.wrapS = src.wrapS;
      tex.wrapT = src.wrapT;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.channel = src.channel;
      done.set(src, tex);
      out.push(tex);
    }
    mat.map = tex;
    mat.needsUpdate = true;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// props

type Box = THREE.Box3;

/** a coloured, non-indexed piece in the actor's own (root-local) space */
function piece(geo: THREE.BufferGeometry, color: number, at: THREE.Vector3, scale?: THREE.Vector3, rot?: THREE.Euler) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  geo.dispose();
  g.deleteAttribute("uv");
  const m = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(rot ?? new THREE.Euler()), scale ?? new THREE.Vector3(1, 1, 1));
  g = g.applyMatrix4(m);
  // THREE.Color already turns an sRGB hex into linear; converting again made hats, aprons and beards near black
  const c = new THREE.Color(color);
  const n = g.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function boxOf(root: THREE.Object3D, re: RegExp, inv: THREE.Matrix4): Box {
  const out = new THREE.Box3();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !re.test(o.name) || !o.visible) return;
    const sm = m as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh) {
      // the skin as posed now, not a cached box from before the bones were scaled
      sm.skeleton.update();
      sm.boundingBox = new THREE.Box3();
      sm.computeBoundingBox();
      out.union(sm.boundingBox!.clone().applyMatrix4(sm.matrixWorld));
    } else out.union(new THREE.Box3().setFromObject(m));
  });
  return out.isEmpty() ? out : out.applyMatrix4(inv);
}

/**
 * Measure the body (bind pose, in the actor's local space), build each prop there, merge per bone, and fix each
 * merged mesh to its bone. Props move with the bone exactly as the skin does.
 */
function fit(a: ModelActor, plan: NpcPlan, detail: 0 | 1, owned: THREE.BufferGeometry[]) {
  if (!plan.props.length) return;
  const root = a.root;
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const head = boxOf(root, /_Head(_Hooded)?$/, inv);
  const torso = boxOf(root, /_Body$/, inv);
  const legs = boxOf(root, /_Leg(Left|Right)$/, inv);
  if (head.isEmpty() || torso.isEmpty() || legs.isEmpty()) return;
  const hs = head.getSize(V(0, 0, 0)), hc = head.getCenter(V(0, 0, 0));
  const ts = torso.getSize(V(0, 0, 0)), tc = torso.getCenter(V(0, 0, 0));
  const floor = legs.min.y;
  const H = head.max.y - floor;
  const byBone = new Map<string, THREE.BufferGeometry[]>();
  const add = (bone: string, g: THREE.BufferGeometry) => byBone.set(bone, [...(byBone.get(bone) ?? []), g]);
  const glow: THREE.BufferGeometry[] = [];
  const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
  const cyl = (rt: number, rb: number, h: number, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
  const sph = (r: number, ws = 10, hs2 = 8) => new THREE.SphereGeometry(r, ws, hs2);
  const front = torso.max.z, back = torso.min.z;

  for (const p of plan.props as Prop[]) {
    const c = p.color;
    switch (p.kind) {
      case "beard": {
        // a full beard: jaw mass, chin point, and a moustache bar
        add("head", piece(sph(0.5), c, V(hc.x, head.min.y + hs.y * 0.3, hc.z + hs.z * 0.3), V(hs.x * 0.86, hs.y * 0.5, hs.z * 0.46)));
        add("head", piece(sph(0.5), c, V(hc.x, head.min.y + hs.y * 0.06, hc.z + hs.z * 0.36), V(hs.x * 0.42, hs.y * 0.34, hs.z * 0.3)));
        add("head", piece(box(1, 1, 1), shade(c, 1.05), V(hc.x, head.min.y + hs.y * 0.45, hc.z + hs.z * 0.47), V(hs.x * 0.5, hs.y * 0.08, hs.z * 0.08)));
        break;
      }
      case "strawHat": {
        const top = head.max.y;
        add("head", piece(cyl(1, 1, 1, 14), c, V(hc.x, top - hs.y * 0.02, hc.z), V(Math.max(hs.x, hs.z) * 1.0, hs.y * 0.035, Math.max(hs.x, hs.z) * 1.0)));
        add("head", piece(cyl(0.7, 0.8, 1, 12), shade(c, 0.9), V(hc.x, top + hs.y * 0.1, hc.z), V(hs.x * 0.62, hs.y * 0.3, hs.z * 0.62)));
        break;
      }
      case "coif": {
        // a kerchief: cloth over the crown and back of the head, knotted behind
        add("head", piece(sph(0.5, 12, 8), c, V(hc.x, head.max.y - hs.y * 0.2, hc.z - hs.z * 0.04), V(hs.x * 1.04, hs.y * 0.56, hs.z * 1.06)));
        add("head", piece(box(1, 1, 1), shade(c, 0.85), V(hc.x, head.max.y - hs.y * 0.42, hc.z - hs.z * 0.5), V(hs.x * 0.2, hs.y * 0.22, hs.z * 0.14), new THREE.Euler(0.4, 0, 0.5)));
        break;
      }
      case "apron": {
        const top = tc.y + ts.y * 0.2, bottom = floor + H * 0.3;
        add("hips", piece(box(ts.x * 0.84, top - bottom, 0.025 * H), c, V(tc.x, (top + bottom) / 2, front + 0.02 * H)));
        add("hips", piece(box(ts.x * 0.5, ts.y * 0.18, 0.02 * H), shade(c, 0.9), V(tc.x, top + ts.y * 0.05, front + 0.017 * H)));
        add("hips", piece(box(ts.x * 0.06, ts.y * 0.2, 0.02 * H), shade(c, 0.8), V(tc.x - ts.x * 0.18, top + ts.y * 0.2, front + 0.01 * H), undefined, new THREE.Euler(0, 0, 0.12)));
        add("hips", piece(box(ts.x * 0.06, ts.y * 0.2, 0.02 * H), shade(c, 0.8), V(tc.x + ts.x * 0.18, top + ts.y * 0.2, front + 0.01 * H), undefined, new THREE.Euler(0, 0, -0.12)));
        break;
      }
      case "tabard": {
        const top = torso.max.y - ts.y * 0.08, bottom = floor + H * 0.34;
        add("hips", piece(box(ts.x * 0.78, top - bottom, 0.02 * H), c, V(tc.x, (top + bottom) / 2, front + 0.018 * H)));
        add("hips", piece(box(ts.x * 0.78, top - bottom, 0.02 * H), shade(c, 0.9), V(tc.x, (top + bottom) / 2, back - 0.018 * H)));
        add("hips", piece(box(ts.x * 0.78, 0.014 * H, 0.024 * H), shade(c, 1.7), V(tc.x, bottom + 0.01 * H, front + 0.02 * H)));
        break;
      }
      case "satchel": {
        const hip = floor + H * 0.5;
        add("hips", piece(box(0.16 * H * 0.72, 0.1 * H, 0.07 * H), c, V(tc.x - ts.x * 0.62, hip, tc.z + ts.z * 0.05)));
        add("chest", piece(box(0.028 * H, ts.y * 1.15, 0.016 * H), shade(c, 0.85), V(tc.x, tc.y, front + 0.008 * H), undefined, new THREE.Euler(0, 0, -0.62)));
        break;
      }
      case "pack": {
        add("chest", piece(box(ts.x * 0.78, ts.y * 1.0, 0.13 * H), c, V(tc.x, tc.y + ts.y * 0.05, back - 0.065 * H)));
        add("chest", piece(cyl(0.05 * H, 0.05 * H, ts.x * 0.9, 9), shade(c, 1.25), V(tc.x, torso.max.y + 0.015 * H, back - 0.06 * H), undefined, new THREE.Euler(0, 0, Math.PI / 2)));
        add("chest", piece(box(0.024 * H, ts.y * 0.9, 0.012 * H), shade(c, 0.7), V(tc.x - ts.x * 0.3, tc.y + ts.y * 0.1, front + 0.006 * H)));
        add("chest", piece(box(0.024 * H, ts.y * 0.9, 0.012 * H), shade(c, 0.7), V(tc.x + ts.x * 0.3, tc.y + ts.y * 0.1, front + 0.006 * H)));
        break;
      }
      case "pouches": {
        const hip = floor + H * 0.52;
        add("hips", piece(box(0.05 * H, 0.06 * H, 0.04 * H), c, V(tc.x + ts.x * 0.56, hip, tc.z + ts.z * 0.2)));
        add("hips", piece(box(0.04 * H, 0.05 * H, 0.04 * H), shade(c, 0.85), V(tc.x - ts.x * 0.22, hip, front + 0.025 * H)));
        break;
      }
      case "basket": {
        const r = 0.085 * H;
        add("hips", piece(cyl(r * 1.05, r * 0.78, 0.11 * H, 10), c, V(tc.x + ts.x * 0.66, floor + H * 0.47, tc.z + ts.z * 0.05)));
        add("hips", piece(cyl(r * 0.92, r * 0.92, 0.012 * H, 10), shade(c, 0.6), V(tc.x + ts.x * 0.66, floor + H * 0.52, tc.z + ts.z * 0.05)));
        break;
      }
      case "mantle": {
        add("chest", piece(cyl(ts.x * 0.62, ts.x * 0.78, ts.y * 0.34, 12), c, V(tc.x, torso.max.y - ts.y * 0.1, tc.z), V(1, 1, 0.8)));
        break;
      }
      case "staff": {
        const hand = a.handL ? boneWorld(a.handL, inv) : V(tc.x + ts.x * 0.75, floor + H * 0.45, tc.z);
        const len = H * 0.82;
        add("handL", piece(cyl(0.011 * H, 0.014 * H, len, 7), c, V(hand.x, floor + len / 2 - 0.02 * H, hand.z)));
        add("handL", piece(sph(0.02 * H, 7, 5), shade(c, 0.8), V(hand.x, floor + len - 0.02 * H, hand.z)));
        break;
      }
      case "lantern": {
        const hand = a.handL ? boneWorld(a.handL, inv) : V(tc.x + ts.x * 0.75, floor + H * 0.45, tc.z);
        add("handL", piece(cyl(0.004 * H, 0.004 * H, 0.1 * H, 5), 0x2a2622, V(hand.x, hand.y - 0.04 * H, hand.z)));
        add("handL", piece(box(0.05 * H, 0.012 * H, 0.05 * H), 0x2a2622, V(hand.x, hand.y - 0.09 * H, hand.z)));
        add("handL", piece(box(0.05 * H, 0.012 * H, 0.05 * H), 0x2a2622, V(hand.x, hand.y - 0.15 * H, hand.z)));
        glow.push(piece(box(0.036 * H, 0.05 * H, 0.036 * H), 0xffffff, V(hand.x, hand.y - 0.12 * H, hand.z)));
        break;
      }
    }
  }

  // Low: the head props read at any distance; torso props are the first thing to go
  const wanted = detail > 0 ? [...byBone.keys()] : ["head"];
  const bones: Record<string, THREE.Object3D | undefined> = { head: root.getObjectByName("head") ?? undefined, hips: root.getObjectByName("hips") ?? undefined, chest: root.getObjectByName("chest") ?? undefined, handL: a.handL };
  const fix = (mesh: THREE.Mesh, to: THREE.Object3D) => {
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    mesh.updateMatrixWorld(true);
    to.attach(mesh);
  };
  for (const bone of wanted) {
    const to = bones[bone];
    const list = byBone.get(bone);
    if (!to || !list?.length) continue;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    owned.push(merged);
    fix(new THREE.Mesh(merged, propMaterial()), to);
  }
  if (detail > 0 && glow.length && bones.handL) {
    const g = mergeGeometries(glow.map((x) => (x.deleteAttribute("color"), x)), false);
    if (g) {
      owned.push(g);
      const m = new THREE.Mesh(g, glowMaterial());
      fix(m, bones.handL);
      m.castShadow = false;
    }
  }
}

function boneWorld(o: THREE.Object3D, inv: THREE.Matrix4) {
  return o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
}

export { shade };
