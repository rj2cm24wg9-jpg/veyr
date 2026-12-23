import * as THREE from "three";
import { tag } from "../engine/tag";
import { BOARD } from "./noticeboard-sight";
import { nearestSpot, onLoopMark, type Spot } from "./loop-mark-spot";

/**
 * The gold lozenge over what the first loop asks for: the noticeboard, or the nearest flint or wood still standing.
 * One small unlit mesh, drawn only while there is something to point at; it does not exist for anyone past the loop.
 */
export function placeLoopMark(root: THREE.Object3D, nodes: readonly Spot[], h: (x: number, z: number) => number) {
  const geo = new THREE.OctahedronGeometry(0.24, 0);
  geo.scale(0.72, 1.25, 0.72);
  const mark = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xe9b04a, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false, fog: false }));
  mark.name = "first-loop-mark";
  mark.renderOrder = 20;
  mark.frustumCulled = false; // it finds its own place each frame, from the eye that is drawing it
  mark.visible = false;
  let want: string | null = null;
  const at = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  mark.onBeforeRender = (_r, _s, camera) => {
    const e = camera.matrixWorld.elements, t = performance.now() / 1000;
    // nearest to the player, who stands a few metres in front of the eye, not to the eye itself
    const l = Math.hypot(e[8], e[10]) || 1, px = e[12] - (e[8] / l) * 5, pz = e[14] - (e[10] / l) * 5;
    const spot = want === "board" ? BOARD : want ? nearestSpot(nodes, want, px, pz) : null;
    if (!spot) { mark.matrixWorld.makeScale(0, 0, 0); return; }
    const far = Math.max(1, Math.hypot(spot.x - e[12], spot.z - e[14]) / 13); // the same size on screen from far off
    at.set(spot.x, h(spot.x, spot.z) + (want === "board" ? 2.75 : 1.5) + 0.35 * far + Math.sin(t * 2.4) * 0.07, spot.z);
    mark.matrixWorld.compose(at, turn.setFromAxisAngle(up, t * 1.3), size.setScalar(far));
  };
  mark.matrixAutoUpdate = false;
  mark.matrixWorldAutoUpdate = false;
  onLoopMark((m) => { want = m; mark.visible = m !== null; });
  root.add(tag(mark, "prop", "shared"));
}
