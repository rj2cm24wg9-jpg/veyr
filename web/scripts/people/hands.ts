/**
 * The first-person view, drawn by the game's own FirstPerson in a grid: any person, suit, weapon, shield, move and screen shape.
 * Served by the dev server at /scripts/people/hands.html and driven by scripts/people/hands.mjs. Not part of the build.
 */
import * as THREE from "three";
import { CAST, type PersonId } from "../../src/game/cast";
import { lookToHuman, type Look } from "../../src/game/look";
import { PLAY_ITEMS } from "../../src/game/data/items";
import type { ArmourLook, HumanAction } from "../../src/game/engine/rig";
import { FirstPerson } from "../../src/game/engine/firstPerson";
import { loadModel, setModelRenderer } from "../../src/game/engine/models";
import { meshy18Url, resolveMeshy18Held } from "../../src/game/engine/meshy18";
import { resolveWeapons01Held, weapons01Url } from "../../src/game/engine/weapons01";
import { armourFromCode } from "../../src/game/play/gear";
import { weaponModel } from "../../src/game/play/weapons";
import { TrinketWear } from "../../src/game/play/worn-trinket";

type Cell = {
  who?: PersonId; look?: Partial<Look>; code?: string; light?: boolean;
  /** false: the sculpted hands that stand in until the person's own have loaded */
  kit?: boolean;
  weapon?: string; shield?: string; /** the amethyst ring */ ring?: boolean;
  action?: HumanAction; /** 0..1 through the move */ at?: number; block?: boolean; parry?: boolean; /** 0..1 */ pull?: number; mining?: boolean; stride?: number; phase?: number;
  /** look closer: how many times, and at which point of the picture (0,0 top left) */
  zoom?: number; on?: [number, number];
  /** or walk round one hand: degrees and metres */
  round?: { hand: "L" | "R"; yaw?: number; pitch?: number; dist?: number };
  label?: string;
  tune?: object;
};
type Job = {
  cells: Cell[]; w?: number; h?: number; cols?: number; light?: boolean; tune?: object;
  /** sun, sky, mirrored light and exposure as `__veyr.lights()` gives them in the game: a clear morning is [3.12, 0.35, 1, 1.66] */
  day?: [number, number, number, number];
};

const canvas = document.getElementById("c") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(1);
setModelRenderer(renderer);

// a warm low sun, a cool sky and a dim image light, about as strong as the game's; and a field to stand in
const world = new THREE.Scene(), eye = new THREE.PerspectiveCamera(73, 1, 0.045, 60);
const sun = new THREE.DirectionalLight(0xffe2b8, 2.6), hemi = new THREE.HemisphereLight(0xa9b6d8, 0x4a3d33, 1.25);
sun.position.set(-2.2, 3.4, 1.4);
world.add(sun, sun.target, hemi);
eye.position.y = 1.65;
{
  const sky = new THREE.Scene(), g = new THREE.SphereGeometry(40, 24, 12), c: number[] = [], up = new THREE.Color(0x8ea2c8), side = new THREE.Color(0xe8c89a), low = new THREE.Color(0x3a322c);
  for (let i = 0; i < g.attributes.position.count; i++) { const y = g.attributes.position.getY(i) / 40, k = y > 0 ? side.clone().lerp(up, Math.min(1, y * 2)) : side.clone().lerp(low, Math.min(1, -y * 5)); c.push(k.r, k.g, k.b); }
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  sky.add(dome);
  world.environment = new THREE.PMREMGenerator(renderer).fromScene(sky, 0.04).texture;
  world.environmentIntensity = 0.55;
  world.add(dome, new THREE.Mesh(new THREE.CircleGeometry(38, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x54603a, roughness: 1 })));
}

const held = new Map<string, Promise<THREE.Object3D>>();
/** What Game.ts syncGear puts in the hand: the modelled weapon where there is one, else the code-built one. */
function weapon(id: string) {
  let p = held.get(id);
  if (!p) held.set(id, (p = (async () => {
    const def = resolveWeapons01Held(PLAY_ITEMS[id]);
    if (!def) { const m = weaponModel(id); await new Promise((r) => setTimeout(r, 900)); return m; }
    const body = (await loadModel(weapons01Url(def.file))).scene.clone(true);
    body.rotation.set(...def.fit.rot); body.scale.setScalar(def.fit.scale); body.position.set(...def.fit.at);
    return new THREE.Group().add(body);
  })()));
  return p;
}
function shield(id: string) {
  let p = held.get(id);
  if (!p) held.set(id, (p = (async () => {
    const d = PLAY_ITEMS[id], def = resolveMeshy18Held({ id, family: d.family, moveset: d.moveset });
    if (!def) { const m = weaponModel(id); await new Promise((r) => setTimeout(r, 900)); return m; }
    const face = (await loadModel(meshy18Url(`${def.key}.glb`))).scene.clone(true);
    face.scale.setScalar(0.7); face.position.y = -0.4 * 0.7;
    const model = new THREE.Group().add(face);
    model.name = def.key;
    return model;
  })()));
  return p;
}

async function one(c: Cell, aspect: number, light: boolean, tune = {}) {
  const look = { ...CAST[c.who ?? "hallam"], ...c.look } as Look, code = c.code ?? "-----";
  const older = code.replace(/z/g, "i").replace(/[vo]/g, "s");
  const hands = new FirstPerson(lookToHuman(look, armourFromCode(older) as ArmourLook));
  const def = PLAY_ITEMS[c.weapon ?? "wpn_fists"], family = def.family, bow = family === "bow";
  if (c.kit !== false) {
    const { handKit, TUNE } = await import("../../src/game/engine/people-hands");
    Object.assign(TUNE, tune, c.tune);
    hands.wear(await handKit(look, code, c.light ?? light));
  }
  if (bow) hands.nockArrow((await loadModel(weapons01Url("shared_weapon_arrow_plain.glb"))).scene);
  const main = c.weapon && c.weapon !== "wpn_fists" ? await weapon(c.weapon) : null, off = c.shield ? await shield(c.shield) : null;
  hands.equip(main, off, bow);
  if (c.ring) new TrinketWear().update([{ def: "trk_home_amethyst_ring", equipped: true }] as never, { mesh: new THREE.Mesh(), bones: { handR: new THREE.Bone() } } as never, null, 0.016, (hands as unknown as { right: THREE.Group }).right);
  const action = c.action ?? "none", dur = 1, p = {
    action, at: (c.at ?? 0) * dur, dur, hitAt: 0.45, phase: c.phase ?? 0, stam: 100, maxStam: 100,
    blocking: !!c.block, blockT: 1, holding: c.pull !== undefined, holdT: (c.pull ?? 0) * 0.35, sprint: false,
  };
  for (let i = 0; i < 60; i++) {
    if (c.parry && i === 58) hands.deflect();
    hands.pose(p, family, 0.05, 0, aspect, c.stride ?? 0, false, !!c.mining);
  }
  return hands;
}

async function show(job: Job) {
  const { cells, w = 480, h = 270, cols = Math.min(4, job.cells.length), light = false } = job, rows = Math.ceil(cells.length / cols);
  renderer.setSize(w * cols, h * rows);
  renderer.setScissorTest(true);
  renderer.info.autoReset = false;
  if (job.day) [sun.intensity, hemi.intensity, world.environmentIntensity, renderer.toneMappingExposure] = job.day;
  const out: object[] = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], hands = await one(c, w / h, light, job.tune), x = (i % cols) * w, y = (rows - 1 - Math.floor(i / cols)) * h;
    const z = c.zoom ?? 1, [u, v] = c.on ?? [0.5, 0.5];
    renderer.setScissor(x, y, w, h);
    renderer.setViewport(x - (u * z - 0.5) * w, y - ((1 - v) * z - 0.5) * h, w * z, h * z);
    eye.aspect = w / h;
    eye.updateProjectionMatrix();
    renderer.autoClear = true;
    renderer.info.reset();
    renderer.render(world, eye);
    const before = renderer.info.render.calls, tris = renderer.info.render.triangles;
    hands.draw(renderer, world, eye, sun, hemi);
    out.push({ cell: i, label: c.label ?? [c.who, c.code, c.weapon, c.action].filter(Boolean).join(" "), draws: renderer.info.render.calls - before, triangles: renderer.info.render.triangles - tris });
    if (c.round) {
      const scene = (hands as unknown as { scene: THREE.Scene }).scene, hand = (hands as unknown as Record<string, THREE.Group>)[c.round.hand === "L" ? "left" : "right"];
      const yaw = ((c.round.yaw ?? 0) * Math.PI) / 180, pitch = ((c.round.pitch ?? 0) * Math.PI) / 180, d = c.round.dist ?? 0.5, a = hand.getWorldPosition(new THREE.Vector3());
      const cam = new THREE.PerspectiveCamera(32, w / h, 0.01, 20);
      cam.position.set(a.x + Math.sin(yaw) * Math.cos(pitch) * d, a.y + Math.sin(pitch) * d, a.z + Math.cos(yaw) * Math.cos(pitch) * d);
      cam.lookAt(a);
      renderer.setViewport(x, y, w, h);
      renderer.setClearColor(0x6f747c);
      renderer.render(scene, cam);
    }
    hands.dispose();
  }
  return out;
}
(window as unknown as { hands: unknown }).hands = { show };
document.title = "ready";
