import * as THREE from "three";
import { tag } from "../engine/tag";
import { BOARD } from "./noticeboard-sight";
import { nearestSpot, onLoopMark, takeLoopGoal, type Spot } from "./loop-mark-spot";

/** Old Penn's hives: where to look for them before the game itself points at them. */
const HIVES = { x: 16.6, z: -8.8 };
/** The middle of Sera's round by the north stakes, Mara's anvil, the village workbench and Corrin's stall: for when the game's own objective points elsewhere. */
const GIVER: Record<string, { x: number; z: number }> = { hives: HIVES, sera: { x: 0, z: 31 }, mara: { x: 9.4, z: 7.4 }, bench: { x: 6.6, z: 14.3 }, corrin: { x: 4.6, z: -4.2 } };
/**
 * The gold lozenge over what the first loop asks for: the noticeboard, the nearest flint or wood still standing,
 * or the objective itself (Sera, a wolf, a carcass), where it steps aside once the player is close enough to see.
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
  const goal = { x: 0, z: 0, set: false };
  const at = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  mark.onBeforeRender = (_r, _s, camera) => {
    const e = camera.matrixWorld.elements, t = performance.now() / 1000;
    // nearest to the player, who stands a few metres in front of the eye, not to the eye itself
    const l = Math.hypot(e[8], e[10]) || 1, px = e[12] - (e[8] / l) * 5, pz = e[14] - (e[10] / l) * 5;
    const g = want === "goal" ? takeLoopGoal() : null;
    if (g) {
      const x = px + Math.sin(g.ang) * g.dist, z = pz + Math.cos(g.ang) * g.dist;
      // it follows a moving wolf smoothly, and jumps to another one
      const k = goal.set && Math.hypot(x - goal.x, z - goal.z) < 5 ? 0.25 : 1;
      goal.x += (x - goal.x) * k; goal.z += (z - goal.z) * k; goal.set = true;
    }
    const spot = want === "board" ? BOARD : want && GIVER[want] ? (Math.hypot(GIVER[want].x - px, GIVER[want].z - pz) > 4 ? GIVER[want] : null) : want === "goal" ? (goal.set && Math.hypot(goal.x - px, goal.z - pz) > 6 ? goal : null) : want ? nearestSpot(nodes, want, px, pz) : null;
    if (!spot) { mark.matrixWorld.makeScale(0, 0, 0); return; }
    const far = Math.max(1, Math.hypot(spot.x - e[12], spot.z - e[14]) / 13); // the same size on screen from far off
    at.set(spot.x, h(spot.x, spot.z) + (want === "board" ? 2.75 : want === "goal" ? 2.2 : 1.5) + 0.35 * far + Math.sin(t * 2.4) * 0.07, spot.z);
    mark.matrixWorld.compose(at, turn.setFromAxisAngle(up, t * 1.3), size.setScalar(far));
  };
  mark.matrixAutoUpdate = false;
  mark.matrixWorldAutoUpdate = false;
  onLoopMark((m) => { want = m; goal.set = false; mark.visible = m !== null; });
  root.add(tag(mark, "prop", "shared"));
}
