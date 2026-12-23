import * as THREE from "three";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import { BOARD_LINES, CATCH, HILL_LINE, RISE, bramRoad, litAt, watching } from "../systems/bramRoad";
import type { Colliders } from "./collide";

/**
 * The lantern road from Cookie's castle to Bram's stones (systems/bramRoad.ts says where and when). Five draws at most, all
 * instanced, the same on every tier: no light, no shadow caster, no texture. None are made from beyond the wood.
 */
const URL = "/models/over_prop_bramlantern_a.glb";
const SIGHT = 85;
/** the middle of the panes, from the foot of the post, in the model's own space */
const PANES = { y: 1.92, z: 0.86 };
const COLD = 0.07;
/** the board hangs lower and larger than it was made, to be read from up the road */
const PLANK = { size: 1.45, drop: 0.86 };

function plain(m: THREE.Mesh): THREE.BufferGeometry {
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
function halo(): THREE.BufferGeometry {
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
  /** what the board says, and what is said at the castle's door */
  lines: Record<"dark" | "stands" | "fallen" | "hill", string>;
  /** `lit`: Cookie is down in this world; `here`: the player is out in it, to see them catch */
  update: (dt: number, now: { lit: boolean; here: boolean; still: boolean; x: number; z: number }) => void;
  /** how many burn, for the checks */
  state: () => { posts: { x: number; z: number }[]; lit: number; shown: boolean };
};

export function buildBramRoad(parent: THREE.Object3D, flat: THREE.Material, groundAt: (x: number, z: number) => number, col: Colliders, clear: (x: number, z: number) => boolean, spark: (x: number, y: number, z: number) => void): BramRoad {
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
  let since: number | null = null, seen = false, drawn = -1, out = 0;
  const all = posts.length * CATCH + RISE;
  const c = new THREE.Color(), warm = new THREE.Color();
  const shine = () => {
    if (!panes || !glow) return;
    posts.forEach((_, i) => {
      const k = since === null ? 0 : litAt(since, i);
      panes!.setColorAt(i, c.setScalar(COLD + (1.25 - COLD) * k));
      glow!.setColorAt(i, warm.setScalar(k));
    });
    // lime wash: pale by any light, and warm once its own lantern burns
    paw?.setColorAt(0, c.setScalar(0.42 + 0.4 * (since === null ? 0 : litAt(since, board))));
    if (paw) paw.instanceColor!.needsUpdate = true;
    panes.instanceColor!.needsUpdate = glow.instanceColor!.needsUpdate = true;
    glow.visible = since !== null;
  };
  void loadModel(URL).then((t) => {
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
    lines: { ...BOARD_LINES, hill: HILL_LINE },
    update(dt, now) {
      if (!seen) {
        // a world where Cookie fell some other day: they have been burning since
        seen = true;
        if (now.lit) since = all;
      }
      root.visible = ready && now.here && posts.some((p) => Math.hypot(p.x - now.x, p.z - now.z) < SIGHT);
      out = now.here ? out + dt : 0;
      if (!now.lit) since = null;
      else if (since === null) { if (ready && watching(now.x, now.z, out)) since = now.still ? all : 0; }
      else if (since < all && now.here) {
        const was = Math.floor(since / CATCH);
        since = Math.min(all, since + dt);
        const i = Math.floor(since / CATCH);
        if (i !== was && pane[i]) spark(pane[i].x, pane[i].y, pane[i].z);
      }
      const k = since ?? -1;
      if (k !== drawn && ready) { drawn = k; shine(); }
    },
    state: () => ({ posts: posts.map(({ x, z }) => ({ x, z })), lit: since === null ? 0 : posts.filter((_, i) => litAt(since!, i) >= 1).length, shown: root.visible }),
  };
}
