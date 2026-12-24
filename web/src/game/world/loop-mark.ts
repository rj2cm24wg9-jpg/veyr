import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tag } from "../engine/tag";
import { BOARD } from "./noticeboard-sight";
import { ANVIL, nearestSpot, onFitting, onLoopMark, onWaymark, takeLoopGoal, WAYMARKS, type Spot } from "./loop-mark-spot";
import { distToPolyline } from "../engine/noise";
import { PATH_MAIN } from "./layout";
import { weaponModel } from "../play/weapons";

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
  placeWaymarks(root, h);
  placeFitting(root, h);
}

/** The lettering, in paint on a weathered board: warm wood, bone letters, an arrow up the road. */
function boardPaint(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#4a3524"; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "rgba(20,12,8,0.45)"; g.lineWidth = 3;
  for (let y = 22; y < 256; y += 42) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(160, y - 7, 340, y + 8, 512, y - 3); g.stroke(); }
  g.strokeStyle = "#b8923f"; g.lineWidth = 8; g.strokeRect(10, 10, 492, 236);
  g.fillStyle = "#f2e6c8"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = "700 76px Cinzel, Georgia, serif";
  g.fillText("COOKIE'S", 214, 84, 370); g.fillText("CASTLE", 214, 174, 370);
  g.beginPath(); // the arrow: straight on
  for (const [x, y] of [[450, 46], [488, 112], [464, 112], [464, 210], [436, 210], [436, 112], [412, 112]]) g.lineTo(x, y);
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Waymarks up the north road, there only while the castle is the thing to find. Built the first time they are wanted:
 * the whole row is one mesh and so one draw call, with no shadows.
 */
function placeWaymarks(root: THREE.Object3D, h: (x: number, z: number) => number) {
  let marks: THREE.Mesh | null = null;
  const build = () => {
    const parts: THREE.BufferGeometry[] = [];
    // the timber wears one plain texel of the board's own paint, between its frame and its lettering
    const timber = (g: THREE.BufferGeometry) => { const uv = g.getAttribute("uv"); for (let i = 0; i < uv.count; i++) uv.setXY(i, 22 / 512, 0.5); return g; };
    for (const w of WAYMARKS) {
      // the painted face looks back down the road, at whoever is walking up it
      let at = 1;
      for (let i = 1; i < PATH_MAIN.length; i++) if (distToPolyline(w.x, w.z, PATH_MAIN.slice(i - 1, i + 1)) < distToPolyline(w.x, w.z, PATH_MAIN.slice(at - 1, at + 1))) at = i;
      const yaw = Math.atan2(PATH_MAIN[at - 1][0] - PATH_MAIN[at][0], PATH_MAIN[at - 1][1] - PATH_MAIN[at][1]);
      const put = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z).rotateY(yaw).translate(w.x, h(w.x, w.z), w.z);
      // big enough to read from the road on a phone
      for (const [g, y, z] of [[new THREE.BoxGeometry(0.22, 3, 0.22), 1.4, -0.1], [new THREE.BoxGeometry(2.4, 1.24, 0.1), 2.1, 0], [new THREE.ConeGeometry(0.21, 0.28, 4), 3.02, -0.1]] as const) parts.push(put(timber(g), 0, y, z));
      parts.push(put(new THREE.PlaneGeometry(2.28, 1.14), 0, 2.1, 0.056));
    }
    const paint = boardPaint();
    // a little of its own light, so it still reads at dusk under the trees
    marks = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ map: paint, emissiveMap: paint, emissive: 0x6a5a40 }));
    marks.name = "castle-waymarks";
    root.add(tag(marks, "prop", "shared"));
  };
  onWaymark((on) => { if (on && !marks) build(); if (marks) marks.visible = on; });
}

/**
 * The first real gear, shown off where it was made: the Copper Sword itself turning over Mara's anvil in a shaft of amber
 * light with sparks going up. There only while the news is fresh. One mesh, so one draw call, with no shadows.
 */
function placeFitting(root: THREE.Object3D, h: (x: number, z: number) => number) {
  let cue: THREE.Mesh | null = null;
  const build = () => {
    // every part as bare triangles with a colour and how solid it is
    const paint = (from: THREE.BufferGeometry, rgba: (i: number, y: number) => [number, number, number, number]) => {
      const g = from.index ? from.toNonIndexed() : from, p = g.getAttribute("position"), c = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) c.set(rgba(i, p.getY(i)), i * 4);
      return new THREE.BufferGeometry().setAttribute("position", p).setAttribute("color", new THREE.BufferAttribute(c, 4));
    };
    // the sword the player now holds, unlit so the copper reads bright under her eaves
    const held = weaponModel("wpn_copper_sword").children[0] as THREE.Mesh;
    const blade = held.geometry.index ? held.geometry.toNonIndexed() : held.geometry.clone(), own = blade.getAttribute("color");
    const warm = new THREE.Color(0xffd090);
    const parts = [paint(blade, (i) => [own.getX(i) * warm.r, own.getY(i) * warm.g, own.getZ(i) * warm.b, 1]).scale(2.4, 2.4, 2.4).translate(0, 0.4, 0)];
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, y = 0.15 + ((i * 0.37) % 1.6), r = 0.26 + (i % 3) * 0.13;
      parts.push(paint(new THREE.OctahedronGeometry(0.028 + (i % 2) * 0.014).translate(Math.cos(a) * r, y, Math.sin(a) * r), () => [1, 0.62, 0.22, 1]));
    }
    // last, so it is drawn last: an open shaft turned inside out, only its far side showing, thinning to nothing upward
    const shaft = new THREE.CylinderGeometry(0.2, 0.52, 2.1, 14, 1, true).translate(0, 1.05, 0).scale(-1, 1, 1);
    parts.push(paint(shaft, (_i, y) => [1, 0.66, 0.24, 0.5 * Math.max(0, 1 - y / 2.1)]));
    cue = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false }));
    cue.name = "forge-fitting";
    const face = h(ANVIL.x, ANVIL.z) + 1.32; // the anvil's face
    cue.position.set(ANVIL.x, face, ANVIL.z);
    cue.onBeforeRender = () => {
      const t = performance.now() / 1000;
      cue!.rotation.y = t * 1.4;
      cue!.position.y = face + Math.sin(t * 2) * 0.05;
      cue!.updateMatrixWorld();
    };
    root.add(tag(cue, "prop", "shared"));
  };
  onFitting((on) => { if (on && !cue) build(); if (cue) cue.visible = on; });
}
