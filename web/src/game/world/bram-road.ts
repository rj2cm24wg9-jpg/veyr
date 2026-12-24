import * as THREE from "three";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import { BOARD_LINES, CATCH, GREEN_LINE, HILL_LINE, RISE, bramRoad, calmEnough, greenAt, haloAt, litAt, watching } from "../systems/bramRoad";
import type { Colliders } from "./collide";

/**
 * The lantern road from Cookie's castle to Bram's stones (systems/bramRoad.ts says where and when). Five draws at most, all
 * instanced, the same on every tier: no light, no shadow caster, no texture. None are made from beyond the wood.
 */
export const LANTERN = "/models/over_prop_bramlantern_a.glb";
const SIGHT = 85;
/** the middle of the panes, from the foot of the post, in the model's own space */
export const PANES = { y: 1.92, z: 0.86 };
const COLD = 0.07;
/** what turns the panes' own amber, and the halo's, to the green of new leaves */
const GREEN = { pane: new THREE.Color(0.42, 1.12, 1.15), halo: new THREE.Color(0.3, 1.55, 2.1), paw: new THREE.Color(0.62, 1.08, 0.66) };
const WHITE = new THREE.Color(1, 1, 1);
/** the board hangs lower and larger than it was made, to be read from up the road */
const PLANK = { size: 1.45, drop: 0.86 };

export function plain(m: THREE.Mesh): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry(), n = m.geometry.attributes.position.count;
  for (const k of ["position", "normal", "color"]) { // unpacked: the model is quantised, each part to its own range
    const from = m.geometry.attributes[k], a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3);
    geo.setAttribute(k, new THREE.BufferAttribute(a, 3));
  }
  if (m.geometry.index) geo.setIndex(Array.from(m.geometry.index.array));
  return geo.applyMatrix4(m.matrixWorld);
}

/** Three crossed discs, bright in the middle and gone at the rim: a halo from any side. */
export function halo(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], N = 14, R = 0.85;
  for (let k = 0; k < 3; k++) {
    const c = Math.cos((k * Math.PI) / 3), s = Math.sin((k * Math.PI) / 3);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2;
      pos.push(0, 0, 0, Math.cos(a) * R * c, Math.sin(a) * R, Math.cos(a) * R * s, Math.cos(b) * R * c, Math.sin(b) * R, Math.cos(b) * R * s);
      col.push(0.5, 0.24, 0.07, 0, 0, 0, 0, 0, 0);
    }
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
}

export type BramRoad = {
  board: { x: number; z: number };
  lines: Record<"dark" | "stands" | "fallen", string>;
  /** `lit`: Cookie is down in this world; `green`: so is Bram; `here`: the player is out in it; `free`: and nothing covers the view; `owed`: his prize may be on its way */
  update: (dt: number, now: { /** the player is in a world, and its flags are known */ inside: boolean; lit: boolean; green: boolean; here: boolean; free: boolean; owed: boolean; still: boolean; x: number; z: number; eye: THREE.Vector3 }) => void;
  /** how many burn, for the checks */
  state: () => { posts: { x: number; z: number }[]; lit: number; green: number; shown: boolean };
};

export function buildBramRoad(parent: THREE.Object3D, flat: THREE.Material, groundAt: (x: number, z: number) => number, col: Colliders, clear: (x: number, z: number) => boolean, spark: (x: number, y: number, z: number) => void, say: (words: string) => void): BramRoad {
  const { posts, board } = bramRoad((x, z) => clear(x, z) && !col.hit(x, z, 0.5));
  const root = tag(new THREE.Group(), "prop", "over");
  root.name = "bram-road";
  root.visible = false;
  parent.add(root);
  for (const p of posts) col.circle(p.x, p.z, 0.24);
  const at = posts.map((p) => new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x, groundAt(p.x, p.z) - 0.1, p.z));
  const pane = at.map((m) => new THREE.Vector3(0, PANES.y, PANES.z).applyMatrix4(m));
  let panes: THREE.InstancedMesh | null = null, paw: THREE.InstancedMesh | null = null, glow: THREE.InstancedMesh | null = null, ready = false;
  const row = (geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4[], name: string) => {
    const mesh = new THREE.InstancedMesh(geo, mat, m.length);
    mesh.name = name;
    m.forEach((k, i) => mesh.setMatrixAt(i, k));
    mesh.computeBoundingSphere();
    root.add(mesh);
    return mesh;
  };
  /** seconds since the first caught; null while they are dark */
  let since: number | null = null, seen = false, drawn = NaN, out = 0;
  /** the same since the first turned green, at Bram's end; null while he stands */
  let turned: number | null = null, calm = 0;
  const all = posts.length * CATCH + RISE;
  const c = new THREE.Color(), warm = new THREE.Color();
  const near = posts.map(() => 1);
  const shine = () => {
    if (!panes || !glow) return;
    posts.forEach((_, i) => {
      const k = since === null ? 0 : litAt(since, i);
      const g = turned === null ? 0 : greenAt(turned, i, posts.length);
      panes!.setColorAt(i, c.lerpColors(WHITE, GREEN.pane, g).multiplyScalar(COLD + (1.25 - COLD) * k));
      glow!.setColorAt(i, warm.lerpColors(WHITE, GREEN.halo, g).multiplyScalar(k * near[i]));
    });
    // lime wash: pale by any light, and warm once its own lantern burns
    paw?.setColorAt(0, c.lerpColors(WHITE, GREEN.paw, turned === null ? 0 : greenAt(turned, board, posts.length)).multiplyScalar(0.42 + 0.4 * (since === null ? 0 : litAt(since, board))));
    if (paw) paw.instanceColor!.needsUpdate = true;
    panes.instanceColor!.needsUpdate = glow.instanceColor!.needsUpdate = true;
    glow.visible = since !== null;
  };
  void loadModel(LANTERN).then((t) => {
    t.scene.updateMatrixWorld(true);
    t.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const geo = plain(m), inBoard = m.name.startsWith("board") || m.parent?.name.startsWith("board");
      if (inBoard) {
        // the plank points up the grove road whichever way its post is turned
        const p = posts[board], here = [new THREE.Matrix4().makeRotationY(-0.12).scale(new THREE.Vector3().setScalar(PLANK.size)).setPosition(p.x, groundAt(p.x, p.z) - PLANK.drop, p.z)];
        if ((m.material as THREE.Material).name === "glow") paw = row(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), here, "bram-road-paw");
        else row(geo, flat, here, "bram-road-board").receiveShadow = true;
      } else if ((m.material as THREE.Material).name === "glow") panes = row(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), at, "bram-road-panes");
      else row(geo, flat, at, "bram-road-posts").receiveShadow = true;
    });
    glow = row(halo(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), pane.map((p) => new THREE.Matrix4().setPosition(p)), "bram-road-halo");
    tag(root, "prop", "over");
    ready = true;
    shine();
  }, () => {});
  return {
    board: { x: posts[board].x, z: posts[board].z },
    lines: BOARD_LINES,
    update(dt, now) {
      // the title screen: whatever world comes next is looked at afresh
      if (!now.inside) {
        seen = false;
        since = turned = null;
      } else if (!seen) {
        // a world where Cookie fell some other day: they have been burning since
        seen = true;
        if (now.lit) since = all;
        if (now.green) turned = all;
      }
      const here = now.here && now.inside;
      root.visible = ready && now.here && posts.some((p) => Math.hypot(p.x - now.x, p.z - now.z) < SIGHT);
      out = here ? out + dt : 0;
      if (!now.lit || !now.inside) since = null;
      else if (since === null) { if (ready && watching(now.x, now.z, out)) { since = now.still ? all : 0; say(HILL_LINE); } }
      else if (since < all && now.here) {
        const was = Math.floor(since / CATCH);
        since = Math.min(all, since + dt);
        const i = Math.floor(since / CATCH);
        if (i !== was && pane[i]) spark(pane[i].x, pane[i].y, pane[i].z);
      }
      // the green waits for the prize to come and be taken, though not for ever, and for the gold to have caught
      calm = now.green && here && now.free ? calm + dt : 0;
      if (!now.green || !now.inside) turned = null;
      else if (turned === null) { if (ready && calmEnough(calm, now.owed) && (since === null || since >= all)) { turned = now.still || since === null ? all : 0; if (since !== null) say(GREEN_LINE); } }
      else if (turned < all && now.here) {
        const was = Math.floor(turned / CATCH);
        turned = Math.min(all, turned + dt);
        const i = Math.floor(turned / CATCH), p = pane[posts.length - 1 - i];
        if (i !== was && p) spark(p.x, p.y, p.z);
      }
      const k = (since ?? -1) + (turned ?? -1) * 100;
      let moved = false;
      if (root.visible && since !== null) pane.forEach((p, i) => {
        const h = haloAt(p.distanceTo(now.eye));
        if (h !== near[i]) { near[i] = h; moved = true; }
      });
      if ((k !== drawn || moved) && ready) { drawn = k; shine(); }
    },
    state: () => ({ posts: posts.map(({ x, z }) => ({ x, z })), lit: since === null ? 0 : posts.filter((_, i) => litAt(since!, i) >= 1).length, green: turned === null ? 0 : posts.filter((_, i) => greenAt(turned!, i, posts.length) >= 1).length, shown: root.visible }),
  };
}
