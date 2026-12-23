// Dev-only: stands the playable character up on an empty floor with the game's own rig, skin, armour, held gear and
// remote-player code, so a change to any of them can be looked at in seconds. Not part of the build (see run.mjs).
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { buildRealisticHuman, Poser, poseHuman, type HumanAction, type HumanLook, type Rig } from "../../src/game/engine/rig.ts";
import { RealSkin, REAL_SKIN_URL } from "../../src/game/engine/realskin.ts";
import { FirstPerson } from "../../src/game/engine/firstPerson.ts";
import { installIbl } from "../../src/game/engine/ibl.ts";
import { loadModel, setModelRenderer, type ModelTemplate } from "../../src/game/engine/models.ts";
import { resolveWeapons01Held, weapons01Url } from "../../src/game/engine/weapons01.ts";
import { meshy18Url, resolveMeshy18Held } from "../../src/game/engine/meshy18.ts";
import { loadGobkit } from "../../src/game/play/gobkit.ts";
import { armourFromCode } from "../../src/game/play/gear.ts";
import { lookToHuman, type Look } from "../../src/game/look.ts";
import { weaponModel } from "../../src/game/play/weapons.ts";
import { RemotePlayer } from "../../src/game/play/remote.ts";
import { PLAY_ITEMS as ITEMS } from "../../src/game/data/items.ts";

const canvas = document.getElementById("c") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
setModelRenderer(renderer);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6b6472);
const sky = new THREE.HemisphereLight(0xc8d0d8, 0x4e4434, 1);
const sun = new THREE.DirectionalLight(0xffd2a0, 2.6);
sun.position.set(3, 4, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 });
sun.shadow.normalBias = 0.02;
scene.add(sky, sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a5648, roughness: 1 }));
floor.receiveShadow = true;
scene.add(floor);
const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
const ibl = installIbl(renderer, scene);

export type Shot = {
  who?: "local" | "remote" | "eye"; look?: Partial<Look>; ar?: string; w?: string; sh?: string; action?: HumanAction; at?: number; move?: number;
  phase?: number; block?: boolean; yaw?: number; pitch?: number; dist?: number; aim?: number; side?: number; low?: boolean; seat?: number;
};
const LOOK: Look = { skin: 1, hair: 0, hairColor: 1, coat: 0, body: 1, beard: 0 };
let clear = () => {};
// Vite's glob finds hero.ts only where it exists, so the same page also draws an older checkout for comparison
const heroMod = import.meta.glob("../../src/game/engine/hero.ts");
async function dressBody(rig: Rig, t: ModelTemplate, look: HumanLook, s: Shot) {
  const [load] = Object.values(heroMod);
  if (!load) return new RealSkin(rig, clone(t.scene));
  const hero = await load() as typeof import("../../src/game/engine/hero.ts");
  const kit = await loadGobkit(hero.HERO_ARMOUR_URL).catch(() => null);
  return hero.wearHero(rig, t, look, { kit, low: s.low, bow: ITEMS[s.w ?? ""]?.family === "bow" });
}

async function dressed(w: string) {
  const held = resolveWeapons01Held({ id: w });
  if (!held) return weaponModel(w);
  const tpl = await loadModel(weapons01Url(held.file));
  const g = new THREE.Group(), b = tpl.scene.clone(true);
  b.rotation.set(...held.fit.rot); b.scale.setScalar(held.fit.scale); b.position.set(...held.fit.at);
  g.add(b);
  return g;
}
async function shieldOf(id: string) {
  const it = ITEMS[id];
  const m = resolveMeshy18Held({ id, family: it?.family ?? "", moveset: it?.moveset ?? "" });
  const g = m ? (await loadModel(meshy18Url(`${m.key}.glb`))).scene.clone(true) : weaponModel(id);
  g.rotation.set(0, Math.PI / 2, 0);
  // mounted as the early-gear work mounts it: a 0.56 m shield centred on the arm
  g.position.set(0.06, 0.05, -0.1);
  if (m) { g.scale.setScalar(0.7); g.position.y -= 0.28; }
  return g;
}

async function shoot(s: Shot, width = 420, height = 600) {
  await ibl;
  clear();
  renderer.setSize(width, height);
  camera.aspect = width / height;
  const look = { ...LOOK, ...s.look }, ar = armourFromCode(s.ar);
  const pose = (t: number, frame: number) => ({
    t, move: s.move ?? 0, phase: (s.phase ?? 0) - (59 - frame) * 0.12 * (s.move ? 1 : 0), action: s.action ?? "none", at: s.at ?? 0.5, block: !!s.block,
    armed: !!s.w, strikeAt: 0.45, style: ITEMS[s.w ?? ""]?.family === "bow" ? "bow" as const : ITEMS[s.w ?? ""]?.family === "staff" ? "staff" as const : undefined,
    ...(s.move ? { plant: s.move > 1.15 ? 0.62 : 0.42 } : {}),
  });
  let root: THREE.Object3D;
  if (s.who === "eye") {
    const fp = new FirstPerson(lookToHuman(look, ar), true);
    const main = s.w ? await dressed(s.w) : null, off = s.sh ? await shieldOf(s.sh) : null;
    const m = { action: s.action ?? "none", at: s.at ?? 0, dur: 1, hitAt: 0.45, phase: 0, blocking: !!s.block, blockT: 1, holding: false, holdT: 0, sprint: false } as const;
    fp.equip(main, off, ITEMS[s.w ?? ""]?.family === "bow");
    for (let i = 0; i < 60; i++) fp.pose(m, ITEMS[s.w ?? ""]?.family ?? "fists" as never, 1 / 60, 0, camera.aspect, 0, true, false);
    camera.position.set(0, 1.6, 0); camera.lookAt(0, 1.4, 4);
    camera.updateMatrixWorld(true);
    renderer.render(scene, camera);
    fp.draw(renderer, scene, camera, sun, sky);
    fp.dispose();
    return null;
  }
  if (s.who === "remote") {
    const r = new RemotePlayer("s", "s", "S", lookToHuman(look), look.body, () => scene, document.getElementById("o")!);
    const net = (z: number) => ({ x: 0, z, y: 0, yw: 0, a: s.action ?? "none", at: s.at ?? 0.5, du: 1e6, ac: 1, mv: (s.move ?? 0) * 4.2, sp: (s.move ?? 0) > 1.2 ? 1 : 0, b: s.block ? 1 : 0, d: 0, zn: "over" as const, hp: 100, mh: 100, w: s.w ?? "wpn_fists", sh: s.sh ? 1 : 0, ar: s.ar ?? "-----" });
    r.apply(net(0), 1000);
    await new Promise((f) => setTimeout(f, 700)); // the body and the gear arrive
    const speed = (s.move ?? 0) * 4.2 / ((s.move ?? 0) > 1.2 ? 1.45 : 1), n = 60 + Math.round((s.phase ?? 0) * 6);
    for (let i = 1; i <= n; i++) { r.apply(net(i * speed / 60 - n * speed / 60), 1000 + i * 1000 / 60); r.update(1 / 60, 1000 + i * 1000 / 60, i / 60, "over"); }
    root = r.rig.group;
    root.position.set(0, 0, 0);
    clear = () => { r.remove(); };
  } else {
    const rig = buildRealisticHuman({ ...lookToHuman(look, ar), keepArmour: true });
    scene.add(rig.group);
    const poser = new Poser(rig);
    const t = await loadGobkit(REAL_SKIN_URL);
    const skin = await dressBody(rig, t, lookToHuman(look, ar), s);
    if (s.w) rig.sockets[ITEMS[s.w]?.family === "bow" ? "gripL" : "gripR"].add(await dressed(s.w));
    if (s.sh) (skin.holder("foreL") ?? rig.bones.foreL).add(await shieldOf(s.sh));
    for (let i = 0; i < 60; i++) { poseHuman(poser, pose(i / 60, i), 1 / 60); skin.sync({ ...pose(i / 60, i), seat: s.seat, shield: !!s.sh }, 1 / 60); }
    root = rig.group;
    clear = () => { skin.dispose(); rig.group.removeFromParent(); };
  }
  const yaw = s.yaw ?? 0.6, d = s.dist ?? 4.6, aim = s.aim ?? 0.95, pitch = s.pitch ?? 0.12;
  camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, aim + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
  camera.position.x += s.side ?? 0;
  camera.lookAt(s.side ?? 0, aim, 0);
  root.updateMatrixWorld(true);
  renderer.render(scene, camera);
  // counts: this character alone, main pass
  let calls = 0, tris = 0;
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry, n = Math.min(g.drawRange.count, g.index?.count ?? g.attributes.position.count) / 3;
    if (n > 0) { calls++; tris += n; }
  });
  // the lowest point of the body above the ground (the cape and gear aside, it is a sole)
  let sole = Infinity;
  const v = new THREE.Vector3();
  root.traverseVisible((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.name.startsWith("hero") || m.name === "hero-armour") return;
    const index = m.geometry.index!;
    for (let i = 0; i < index.count; i++) sole = Math.min(sole, m.getVertexPosition(index.getX(i), v).applyMatrix4(m.matrixWorld).y);
  });
  return { calls, tris: Math.round(tris), sole };
}
Object.assign(window, { shoot, studio: { scene, renderer, THREE, camera }, ready: true });
