import * as THREE from "three";
import type { Mats } from "../engine/materials";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import type { Colliders } from "./collide";
import { onHide } from "./loop-mark-spot";
import { BOARD, sightBoard } from "./noticeboard-sight";

const URL = "/models/over_prop_noticeboard_a.glb";
const HIDE = "/models/over_prop_wolfhide_a.glb";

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
    // Sera's hide, on its arm off the near post: fetched only for a character who has earned it
    let hide: THREE.Object3D | null = null, asked = false, shown = false;
    onHide((v) => {
      shown = v;
      if (hide) hide.visible = v;
      if (!v || asked) return;
      asked = true;
      void loadModel(HIDE).then((t) => {
        hide = t.scene.clone(true);
        hide.name = "noticeboard-hide";
        hide.position.copy(board.position);
        hide.position.y += 0.46; // the tail's tip, clear of the ground (HANG in build-wolfhide.py)
        hide.rotation.y = BOARD.rot;
        hide.visible = shown;
        hide.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = M.flat; });
        root.add(tag(hide, "prop", "shared"));
        hide.updateMatrixWorld(true);
      }).catch(() => { asked = false; });
    });
  }).catch(() => { /* the village stands without it, and the Journal still has every quest */ });
}
