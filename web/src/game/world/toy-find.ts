import * as THREE from "three";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import { lead, TOY, type Spot } from "./toy-way";

const URL = "/models/over_prop_toysoldier_a.glb";

let goalGlint: THREE.Object3D | null = null, soldier: THREE.Object3D | null = null, glint: THREE.Object3D | null = null, ear: THREE.Object3D | null = null;
function show() {
  if (soldier) soldier.visible = lead.lies;
  if (glint) glint.visible = lead.lies;
  if (goalGlint) goalGlint.visible = !!lead.goal;
  if (ear) ear.visible = lead.lies || lead.seeking || lead.listening;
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
  speck.onBeforeRender = (_r, _s, camera) => { lead.eye.set(camera.matrixWorld.elements); lead.seen = performance.now(); };
  root.add(tag(speck, "prop", "shared"));
  ear = speck;
  lead.ground = h;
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
  goalGlint = spark(() => lead.goal, 1.25);
  let asked = false;
  const load = () => {
    if (asked || !lead.lies) return;
    asked = true;
    void loadModel(URL).then((t) => {
      const m = t.scene.clone(true);
      m.scale.setScalar(1.35);
      m.position.set(TOY.x, h(TOY.x, TOY.z) + 0.02, TOY.z);
      m.rotation.y = 0.7;
      m.visible = lead.lies;
      root.add(tag(m, "prop", "shared"));
      m.updateMatrixWorld(true);
      soldier = m;
    }).catch(() => { asked = false; });
  };
  lead.changed = () => { load(); show(); };
  lead.changed();
}
