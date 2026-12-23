import * as THREE from "three";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import { CHEST } from "../systems/shelter-lead";
import { AIM, BOX, wayTo } from "../systems/toy-lead";

/** On the verge between where a new character wakes and the noticeboard, clear of the market and of every villager's spot. */
export const TOY = { x: 3.1, z: -19.5 } as const;
const URL = "/models/over_prop_toysoldier_a.glb";

let lies = false, seeking = false, home = false, homeGlint: THREE.Object3D | null = null, soldier: THREE.Object3D | null = null, glint: THREE.Object3D | null = null, ear: THREE.Object3D | null = null;
const eye = new Float32Array(16);
let ground = (_x: number, _z: number) => 0;
let seen = -Infinity;
function show() {
  if (soldier) soldier.visible = lies;
  if (glint) glint.visible = lies;
  if (homeGlint) homeGlint.visible = home;
  if (ear) ear.visible = lies || seeking || home;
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
  // small and dim in the dirt, so it catches the light: a slow turning spark above it, and one over the chest at home
  const geo = new THREE.OctahedronGeometry(0.075), gold = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  const spark = (at: { x: number; z: number }, up: number) => {
    const s = new THREE.Mesh(geo, gold);
    s.name = "lead-glint";
    const lift = h(at.x, at.z) + up;
    s.position.set(at.x, lift, at.z);
    s.scale.y = 1.8;
    s.onBeforeRender = () => {
      const t = performance.now() / 1000;
      s.position.y = lift + Math.sin(t * 2.2) * 0.07;
      s.rotation.y = t * 1.6;
      s.updateMatrixWorld();
    };
    root.add(tag(s, "prop", "shared"));
    return s;
  };
  glint = spark(TOY, 0.62);
  homeGlint = spark({ x: CHEST.x - 0.4, z: CHEST.z - 0.4 }, 1.15);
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

export function setToy(v: { lies: boolean; seeking: boolean; home: boolean }) {
  lies = v.lies;
  seeking = v.seeking;
  home = v.home;
  want();
  show();
}

/** Where the soldier and the box are from the player, on the last frame drawn; null when none has been drawn lately. */
export function toyWay(view: { first: boolean; wide: boolean }, now: number) {
  if (now - seen > 1500) return null;
  const sight = view.first ? null : { ground, side: view.wide ? AIM.side : 0 };
  return { toy: wayTo(eye, TOY, sight), box: wayTo(eye, BOX, sight), chest: wayTo(eye, CHEST, sight) };
}
