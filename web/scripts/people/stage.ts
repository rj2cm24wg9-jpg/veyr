/**
 * The people stage: any person, any suit, any move of the real rig, drawn by the game's own code in a grid.
 * Served by the dev server at /scripts/people/stage.html and driven by scripts/people/stage.mjs. Not part of the build.
 */
import * as THREE from "three";
import { CAST, type PersonId } from "../../src/game/cast";
import { lookToHuman, type Look } from "../../src/game/look";
import { dress, peopleLoading, type Dressed } from "../../src/game/engine/people";
import { setModelRenderer } from "../../src/game/engine/models";
import { Poser, buildRealisticHuman, poseHuman, type HumanAction, type Rig } from "../../src/game/engine/rig";
import { SteedBody } from "../../src/game/play/steed";
import { RIDER_HIP } from "../../src/game/data/steed";
import { PLAY_ITEMS } from "../../src/game/data/items";
import { GLB_HELD, secondHold, styleOf, weaponModel } from "../../src/game/play/weapons";

type Cell = {
  who?: PersonId; look?: Partial<Look>; code?: string; light?: boolean;
  action?: HumanAction; at?: number; move?: number; phase?: number; block?: boolean; style?: "bow" | "staff" | "spear"; ride?: boolean;
  weapon?: string; shield?: string; yaw?: number; pitch?: number; dist?: number; fov?: number; aim?: [number, number, number];
  /** flat colours: what is the wearer's own in red, the suit in green */
  flat?: boolean;
};
/** `sun`: how far round the light goes, in degrees: 0 on their faces, 180 on their backs */
type Job = { cells: Cell[]; w?: number; h?: number; cols?: number; light?: boolean; bg?: number; sun?: number };

const canvas = document.getElementById("c") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(1);
setModelRenderer(renderer);

// a warm low sun, a cool sky and a dim image light, about as strong as the game's
const scene = new THREE.Scene();
const sun = new THREE.DirectionalLight(0xffe2b8, 2.6), hemi = new THREE.HemisphereLight(0xa9b6d8, 0x4a3d33, 1.25), rim = new THREE.DirectionalLight(0x8fa4ff, 0.7);
sun.position.set(-2.2, 3.4, 3); rim.position.set(2.5, 2.6, -3);
const lamps = new THREE.Group().add(sun, rim);
scene.add(lamps, hemi);
{
  const sky = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 12), c: number[] = [], up = new THREE.Color(0x8ea2c8), side = new THREE.Color(0xe8c89a), low = new THREE.Color(0x3a322c);
  for (let i = 0; i < g.attributes.position.count; i++) { const y = g.attributes.position.getY(i) / 10, k = y > 0 ? side.clone().lerp(up, Math.min(1, y * 2)) : side.clone().lerp(low, Math.min(1, -y * 5)); c.push(k.r, k.g, k.b); }
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  sky.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(sky, 0.04).texture;
  scene.environmentIntensity = 0.55;
}
const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5c5a55, roughness: 1 }));
scene.add(floor);
const red = new THREE.MeshBasicMaterial({ color: 0xff0000 }), green = new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.DoubleSide });

/** A held item once its file, if it has one, has taken the place of the code-built stand-in. */
async function held(id: string) {
  const g = weaponModel(id), first = g.children[0];
  if (GLB_HELD[id] || id === "shield") for (let i = 0; i < 200 && g.children[0] === first; i++) await new Promise((r) => setTimeout(r, 25));
  return g;
}

async function one(c: Cell, light: boolean) {
  const look = { ...CAST[c.who ?? "hallam"], ...c.look } as Look;
  const rig: Rig = buildRealisticHuman(lookToHuman(look));
  if (c.weapon) rig.sockets[c.style === "bow" ? "gripL" : "gripR"].add(await held(c.weapon));
  const skin = (await dress(rig, look, c.code ?? "-----", c.light ?? light)) as Dressed;
  if (c.shield) { const s = await held(c.shield); s.rotation.set(0, Math.PI / 2, 0); s.position.set(0.06, 0.05, -0.1); (skin.holder("foreL") ?? rig.bones.foreL).add(s); }
  const poser = new Poser(rig);
  const pose = { t: 1.2, move: c.ride ? 0 : c.move ?? 0, phase: c.phase ?? 0, action: c.action ?? "none", at: c.at ?? 0, block: c.block ?? false, armed: !!c.weapon, style: c.style ?? styleOf(PLAY_ITEMS[c.weapon ?? ""]?.family ?? ""), two: c.weapon ? secondHold(PLAY_ITEMS[c.weapon]?.family ?? "", c.action === "gather") : undefined } as Parameters<typeof poseHuman>[1];
  skin.ride = !!c.ride;
  for (let i = 0; i < 40; i++) poseHuman(poser, pose, 0.05);
  skin.sync();
  if (c.flat) skin.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isMesh) m.material = m.name === "body" || m.name === "hair" ? red : green; });
  return { rig, skin };
}

async function show(job: Job) {
  const { cells, w = 300, h = 520, cols = Math.min(6, job.cells.length), light = false } = job, rows = Math.ceil(cells.length / cols);
  renderer.setSize(w * cols, h * rows);
  renderer.setClearColor(job.bg ?? 0x6f747c);
  renderer.setScissorTest(true);
  renderer.autoClear = true;
  lamps.rotation.y = ((job.sun ?? 0) * Math.PI) / 180;
  const out: { calls: number; triangles: number }[] = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], { rig, skin } = await one(c, light);
    scene.add(rig.group);
    // a rider comes with the horse, seated on it as the game does it
    const steed = c.ride ? new SteedBody() : null;
    if (steed) {
      while (!steed.ready) await new Promise((r) => setTimeout(r, 50));
      for (let n = 0; n < 40; n++) steed.update(1 / 30, c.move ?? 0);
      rig.group.position.y = steed.seat - RIDER_HIP;
      scene.add(steed.group);
    }
    floor.visible = !c.flat;
    const yaw = ((c.yaw ?? 25) * Math.PI) / 180, pitch = ((c.pitch ?? 6) * Math.PI) / 180, d = c.dist ?? 4.6, a = new THREE.Vector3(...(c.aim ?? [0, 0.95, 0]));
    const cam = new THREE.PerspectiveCamera(c.fov ?? 28, w / h, 0.05, 30);
    cam.position.set(a.x + Math.sin(yaw) * Math.cos(pitch) * d, a.y + Math.sin(pitch) * d, a.z + Math.cos(yaw) * Math.cos(pitch) * d);
    cam.lookAt(a);
    const x = (i % cols) * w, y = (rows - 1 - Math.floor(i / cols)) * h;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(scene, cam);
    out.push({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
    scene.remove(rig.group);
    skin.dispose();
    steed?.dispose();
  }
  return out;
}
(window as unknown as { stage: unknown }).stage = { show, one, THREE, loading: peopleLoading };
document.title = "ready";
