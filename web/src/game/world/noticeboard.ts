import * as THREE from "three";
import type { Mats } from "../engine/materials";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import type { Colliders } from "./collide";
import { onHung, type Keepsake } from "./loop-mark-spot";
import { BOARD, sightBoard } from "./noticeboard-sight";

const URL = "/models/over_prop_noticeboard_a.glb";
/** `up`: how high each model's lowest point hangs (HANG in its build script). */
const KEEPSAKES: Record<Keepsake, { url: string; up: number }> = {
  hide: { url: "/models/over_prop_wolfhide_a.glb", up: 0.46 },
  lantern: { url: "/models/over_prop_copperlantern_a.glb", up: 1.16 },
  honey: { url: "/models/over_prop_honeyshelf_a.glb", up: 0.42 },
};
/** The lantern's panes: they shine by themselves, so there is no light to pay for. */
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });

/** One mesh on the village's own painted material: one draw call, no texture, no light. */
export function placeNoticeboard(root: THREE.Object3D, M: Mats, col: Colliders, h: (x: number, z: number) => number) {
  col.box(BOARD.x, BOARD.z, 2.1, 0.3, BOARD.rot);
  void loadModel(URL).then((t) => {
    const board = t.scene.clone(true);
    board.name = "noticeboard";
    board.position.set(BOARD.x, h(BOARD.x, BOARD.z), BOARD.z);
    board.rotation.y = BOARD.rot;
    board.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.material = M.flat;
      m.onBeforeRender = (_r, _s, camera) => sightBoard(camera.matrixWorld.elements, performance.now());
    });
    root.add(tag(board, "prop", "shared"));
    board.updateMatrixWorld(true);
    for (const [k, { url, up }] of Object.entries(KEEPSAKES) as [Keepsake, { url: string; up: number }][]) hang(k, url, up);
    // on its arm off a post: fetched only for a character who has earned it
    function hang(k: Keepsake, url: string, up: number) {
      let it: THREE.Object3D | null = null, asked = false, shown = false;
      onHung(k, (v) => {
        shown = v;
        if (it) it.visible = v;
        if (!v || asked) return;
        asked = true;
        void loadModel(url).then((t) => {
          it = t.scene.clone(true);
          it.name = `noticeboard-${k}`;
          it.position.copy(board.position);
          it.position.y += up;
          it.rotation.y = BOARD.rot;
          it.visible = shown;
          it.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.isMesh) m.material = (m.material as THREE.Material).name === "glow" ? GLOW : M.flat;
          });
          root.add(tag(it, "prop", "shared"));
          it.updateMatrixWorld(true);
        }).catch(() => { asked = false; });
      });
    }
  }).catch(() => { /* the village stands without it, and the Journal still has every quest */ });
}
