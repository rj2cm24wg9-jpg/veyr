import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Mats } from "../engine/materials";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import type { Colliders } from "./collide";
import { onHung, type Keepsake } from "./loop-mark-spot";
import { placeToy } from "./toy-find";
import { BOARD, sightBoard } from "./noticeboard-sight";

const URL = "/models/over_prop_noticeboard_a.glb";
/** `up`: how high each model's lowest point hangs (HANG in its build script). */
const KEEPSAKES: Record<Keepsake, { url: string; up: number }> = {
  hide: { url: "/models/over_prop_wolfhide_a.glb", up: 0.46 },
  lantern: { url: "/models/over_prop_copperlantern_a.glb", up: 1.16 },
  honey: { url: "/models/over_prop_honeyshelf_a.glb", up: 0.42 },
  hat: { url: "/models/over_prop_cookiehat_a.glb", up: 2.386 },
  fire: { url: "/models/over_prop_watchfire_a.glb", up: -0.05 },
};
/** The lantern's panes and the watch-fire's embers: they shine by themselves, so there is no light to pay for. */
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });

type Part = { geo: THREE.BufferGeometry; glow: boolean };
/** A packed model's meshes as plain geometry in the board's own space, so that any of them can be joined. */
function parts(scene: THREE.Object3D, up: number): Part[] {
  const out: Part[] = [], lift = new THREE.Matrix4().makeTranslation(0, up, 0);
  scene.updateMatrixWorld(true);
  const home = scene.matrixWorld.clone().invert();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = new THREE.BufferGeometry(), n = m.geometry.attributes.position.count;
    for (const k of ["position", "normal", "color"]) { // unpacked: the models are quantised, each to its own range
      const from = m.geometry.attributes[k], a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = from.getX(i); a[i * 3 + 1] = from.getY(i); a[i * 3 + 2] = from.getZ(i); }
      geo.setAttribute(k, new THREE.BufferAttribute(a, 3));
    }
    geo.setIndex(m.geometry.index ? Array.from(m.geometry.index.array) : Array.from({ length: n }, (_, i) => i));
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(home, m.matrixWorld).premultiply(lift));
    out.push({ geo, glow: (m.material as THREE.Material).name === "glow" });
  });
  return out;
}

/**
 * The board and whatever hangs by it for this character, joined into one mesh on the village's own painted material (and one
 * more, unlit, for what glows): the same two draws however much has been earned. No texture, no light.
 */
export function placeNoticeboard(root: THREE.Object3D, M: Mats, col: Colliders, h: (x: number, z: number) => number) {
  col.box(BOARD.x, BOARD.z, 2.1, 0.3, BOARD.rot);
  placeToy(root, h); // the soldier lost further up the road
  void loadModel(URL).then((t) => {
    const have = new Map<Keepsake, Part[]>(), shown = new Set<Keepsake>(), asked = new Set<Keepsake>();
    const base = parts(t.scene, 0);
    const mesh = (name: string, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      m.name = name;
      m.position.set(BOARD.x, h(BOARD.x, BOARD.z), BOARD.z);
      m.rotation.y = BOARD.rot;
      m.visible = false;
      root.add(tag(m, "prop", "shared"));
      m.updateMatrixWorld(true);
      return m;
    };
    const board = mesh("noticeboard", M.flat), glow = mesh("noticeboard-glow", GLOW);
    board.castShadow = board.receiveShadow = true;
    board.onBeforeRender = (_r, _s, camera) => sightBoard(camera.matrixWorld.elements, performance.now());
    const join = () => {
      const up = [...have].filter(([k]) => shown.has(k)), all = [...base, ...up.flatMap(([, p]) => p)];
      for (const [m, lit] of [[board, false], [glow, true]] as const) {
        const geos = all.filter((p) => p.glow === lit).map((p) => p.geo);
        m.geometry.dispose();
        m.geometry = geos.length ? mergeGeometries(geos, false)! : new THREE.BufferGeometry();
        m.visible = geos.length > 0;
      }
      board.userData.hung = up.map(([k]) => k);
    };
    join();
    for (const [k, { url, up }] of Object.entries(KEEPSAKES) as [Keepsake, { url: string; up: number }][]) onHung(k, (v) => {
      if (v === shown.has(k)) return;
      if (v) shown.add(k); else shown.delete(k);
      if (have.has(k)) return join();
      if (!v || asked.has(k)) return;
      asked.add(k); // fetched only for a character who has earned it
      void loadModel(url).then((g) => { have.set(k, parts(g.scene, up)); join(); }).catch(() => { asked.delete(k); });
    });
  }).catch(() => { /* the village stands without it, and the Journal still has every quest */ });
}
