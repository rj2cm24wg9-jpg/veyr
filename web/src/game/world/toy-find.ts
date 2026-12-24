import * as THREE from "three";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import { CHEST } from "../systems/shelter-lead";
import { AIM, BOX, wayTo } from "../systems/toy-lead";
import { CREEK } from "./layout";

/** On the verge between where a new character wakes and the noticeboard, clear of the market and of every villager's spot. */
export const TOY = { x: 3.1, z: -19.5 } as const;
const URL = "/models/over_prop_toysoldier_a.glb";

export type Spot = { x: number; z: number };
const at = (x: number, z: number): Spot => ({ x, z });
/** on the creek's bank, as overworld.ts sets its flint */
const creek = (x: number, off: number): Spot => {
  const [cx, cz] = CREEK.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
  return at(cx, cz + off);
};
/** Where the leads point, as the world places these things (scripts/first-pick.mjs holds them to the world's own). */
export const SPOTS = {
  chest: [at(CHEST.x, CHEST.z)],
  flint: [creek(-6, -3.2), creek(13, 3.4), creek(-24, -3.4), creek(30, -3.2)],
  wood: [at(-9, 35), at(10.5, 37), at(-13, 61)],
  fibre: [at(8, 24), at(-6.5, 31.5), at(-16, 52)],
  make: [at(6.6, 14.3)],
  stone: [at(15, 55), at(-25, 75)],
} as const;

let lies = false, seeking = false, listening = false, goal: Spot | null = null, goalGlint: THREE.Object3D | null = null, soldier: THREE.Object3D | null = null, glint: THREE.Object3D | null = null, ear: THREE.Object3D | null = null;
const eye = new Float32Array(16);
let ground = (_x: number, _z: number) => 0;
let seen = -Infinity;
function show() {
  if (soldier) soldier.visible = lies;
  if (glint) glint.visible = lies;
  if (goalGlint) goalGlint.visible = !!goal;
  if (ear) ear.visible = lies || seeking || listening;
}

/**
 * The soldier on the road, and an unseen speck that is always "drawn" while the lead is open so that the interface can be told
 * where the player is looking from. The soldier is fetched only for a character who is to find it.
 */
export function placeToy(root: THREE.Object3D, h: (x: number, z: number) => number) {
  const speck = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0], 3)),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  speck.name = "toy-ear";
  speck.frustumCulled = false;
  speck.onBeforeRender = (_r, _s, camera) => { eye.set(camera.matrixWorld.elements); seen = performance.now(); };
  root.add(tag(speck, "prop", "shared"));
  ear = speck;
  ground = h;
  // small and dim in the dirt, so it catches the light: a slow turning spark above it, and one over wherever the lead points
  const geo = new THREE.OctahedronGeometry(0.075), gold = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  const spark = (where: () => Spot | null, up: number) => {
    const s = new THREE.Mesh(geo, gold);
    s.name = "lead-glint";
    s.scale.y = 1.8;
    s.frustumCulled = false; // it moves as the lead moves on, and places itself as it is drawn
    s.onBeforeRender = () => {
      const p = where();
      if (!p) return;
      const t = performance.now() / 1000;
      s.position.set(p.x, h(p.x, p.z) + up + Math.sin(t * 2.2) * 0.07, p.z);
      s.rotation.y = t * 1.6;
      s.updateMatrixWorld();
    };
    root.add(tag(s, "prop", "shared"));
    return s;
  };
  glint = spark(() => TOY, 0.62);
  goalGlint = spark(() => goal, 1.25);
  let asked = false;
  const load = () => {
    if (asked || !lies) return;
    asked = true;
    void loadModel(URL).then((t) => {
      const m = t.scene.clone(true);
      m.scale.setScalar(1.35);
      m.position.set(TOY.x, h(TOY.x, TOY.z) + 0.02, TOY.z);
      m.rotation.y = 0.7;
      m.visible = lies;
      root.add(tag(m, "prop", "shared"));
      m.updateMatrixWorld(true);
      soldier = m;
    }).catch(() => { asked = false; });
  };
  want = load;
  load();
  show();
}
let want = () => {};
/** Is somebody here within reach of the soldier while it lies there to be found? */
export const toyBy = (x: number, z: number) => lies && Math.hypot(x - TOY.x, z - TOY.z) < 3;

export function setToy(v: { lies: boolean; seeking: boolean; goal: Spot | null; listening: boolean }) {
  listening = v.listening;
  lies = v.lies;
  seeking = v.seeking;
  goal = v.goal;
  want();
  show();
}

/**
 * Where the soldier, the box and the nearest of `spots` are from the player, on the last frame drawn; null when none has been
 * drawn lately.
 */
export function toyWay(view: { first: boolean; wide: boolean }, now: number, spots: readonly Spot[] = []) {
  if (now - seen > 1500) return null;
  const sight = view.first ? null : { ground, side: view.wide ? AIM.side : 0 };
  const near = spots.map((p) => ({ ...wayTo(eye, p, sight), at: p })).sort((a, b) => a.dist - b.dist)[0];
  return { toy: wayTo(eye, TOY, sight), box: wayTo(eye, BOX, sight), goal: near };
}
