import * as THREE from "three";
import { surface } from "../engine/surface.ts";
import { tag } from "../engine/tag";
import { isPine } from "./pine";
import { flatten, flowerGeo, grassGeo, mushroomGeo, pineCards, prep, rockGeo, stumpGeo, tint, treeGeo, windyStems } from "../engine/kit";
import type { Mats } from "../engine/materials";
import { rng } from "../engine/noise";
import { ZONES } from "../data/zones.ts";
import { NODE_DEFS, type NodeData, type NodeKind } from "../data/world.ts";
import type { Colliders } from "./collide";
import { seamNodes } from "./mining";
import { NodeBatch } from "./node-batch";
import { dressNode } from "../look/crag";
import { lowTier } from "../engine/lowTier";
import type { Ore, Seam } from "../data/mining";

/** A gatherable node in a scene: its data, where it stands, and the mesh that shrinks as it is spent. */
type NodeSpot = { id: string; item: string; tier: number; seal: string | null; x: number; z: number; y: number; max: number };
export type SeamNode = NodeSpot & { kind: Ore; seam: Seam; showDamage: (left: number) => void; growTree?: undefined };
export type NodeDef = SeamNode | (NodeSpot & { kind: NodeKind; seam?: undefined; mesh: THREE.Object3D; growTree?: (left: number, dt: number) => void });

const nodeMat = surface({ vertexColors: true });
/** the herbs in flower, which bend with the meadow around them */
const herbMat = windyStems(surface({ vertexColors: true }), 0.35);

/**
 * Builds one node's mesh at world (x, z). Shared by every zone builder so a coal seam looks
 * the same in the Kingdom as in Blackwood.
 */
export function makeNode(M: Mats, root: THREE.Object3D, col: Colliders, d: NodeData, x: number, z: number, y: number): NodeDef {
  const r = rng(d.id.split("").reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0);
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, px = 0, py = 0, pz = 0, ry = 0, s = 1) => {
    const m = new THREE.Mesh(geo, nodeMat);
    m.position.set(px, py, pz);
    m.rotation.y = ry;
    m.scale.setScalar(s);
    g.add(m);
    return m;
  };
  const veinRock = (seed: number, base: number, vein: [number, number, number], scale: number, py: number) => {
    const rg = rockGeo(seed, false, base);
    const c = rg.getAttribute("color");
    const p = rg.getAttribute("position");
    for (let k = 0; k < c.count; k++) if (Math.sin(p.getX(k) * 7 - p.getY(k) * 9 + seed) > 0.62) c.setXYZ(k, vein[0], vein[1], vein[2]);
    add(rg, 0, py, 0, r() * 6, scale);
  };
  let radius = 0.5, stems = 0;
  switch (d.kind) {
    case "flint":
      for (let i = 0; i < 5; i++) {
        const geo = new THREE.IcosahedronGeometry(0.28 + r() * 0.12, 0);
        geo.scale(1, 0.7, 1.2);
        tint(geo, i % 2 ? 0x2c2b2a : 0x3a3836);
        add(prep(geo), (r() - 0.5) * 0.9, 0.12, (r() - 0.5) * 0.9, r() * 6);
      }
      break;
    case "fibre":
    case "wheat": {
      const tall = grassGeo(d.id.length * 7, 22, d.kind === "wheat" ? 1.1 : 1.2);
      const c = tall.getAttribute("color");
      for (let i = 0; i < c.count; i++) {
        if (d.kind === "wheat") c.setXYZ(i, 0.78, 0.64, 0.3);
        else c.setXYZ(i, c.getX(i) * 1.25, c.getY(i) * 1.12, c.getZ(i) * 0.75);
      }
      const m = tag(new THREE.Mesh(tall, M.grass), "foliage");
      m.scale.setScalar(1.4);
      g.add(m);
      radius = 0.2;
      break;
    }
    case "marigold":
    case "widowsveil": {
      for (let i = 0; i < 5; i++) {
        const f = flowerGeo(d.id.length * 3 + i);
        tint(f, d.kind === "marigold" ? 0xe88a2a : 0xd8e0d4);
        stems = f.userData.sway.scale;
        add(f, (r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8, r() * 6, 1.3);
      }
      radius = 0.2;
      break;
    }
    case "rotcap":
      for (let i = 0; i < 4; i++) {
        const m = mushroomGeo(i + 3);
        tint(m, 0x7a6a5a);
        add(m, (r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7, r() * 6, 1.6);
      }
      radius = 0.25;
      break;
    case "stone":
      add(rockGeo(9, true, 0x9a948a), 0, 0.5, 0, r() * 6, 1.1);
      radius = 1.0;
      break;
    case "copper":
      for (let i = 0; i < 3; i++) veinRock(20 + i, 0x8a6a4a, [0.45, 0.3, 0.12], 0.45 + r() * 0.15, 0.25);
      break;
    case "coal":
      for (let i = 0; i < 3; i++) veinRock(30 + i, 0x5a5650, [0.08, 0.08, 0.09], 0.5 + r() * 0.15, 0.3);
      break;
    case "iron":
      veinRock(41, 0x4a4c50, [0.32, 0.36, 0.42], 1.6, 0.8);
      radius = 1.6;
      break;
    case "blackiron":
      veinRock(55, 0x2a2a2e, [0.05, 0.06, 0.1], 1.4, 0.7);
      radius = 1.4;
      break;
  }
  const baked = (!lowTier() && dressNode(d.kind, g)) || flatten(g, stems ? herbMat : nodeMat);
  if (stems) {
    const p = baked.geometry.getAttribute("position");
    baked.geometry.setAttribute("aSway", new THREE.BufferAttribute(Float32Array.from({ length: p.count }, (_, i) => Math.max(0, p.getY(i)) / stems), 1));
  }
  baked.castShadow = true;
  baked.receiveShadow = true;
  const holder = new THREE.Group();
  holder.add(baked);
  holder.position.set(x, y, z);
  root.add(holder);
  if (radius > 0.3) col.circle(x, z, radius);
  return { id: d.id, kind: d.kind, item: d.item, tier: d.tier, seal: d.seal, x, z, y, max: d.max, mesh: holder };
}

export function treeNodes(M: Mats, root: THREE.Object3D, col: Colliders, trees: readonly { d: NodeData; x: number; y: number; z: number }[]): NodeDef[] {
  if (!trees.length) return [];
  const maxSize = Math.max(...trees.map(({ d }) => d.tier >= 4 ? 1.9 : d.tier >= 2 ? 1.5 : 1));
  const geo = treeGeo("young", 47);
  const wood = geo.trunk.getAttribute("position").count;
  geo.trunk.dispose();
  geo.leaves.dispose();
  const vertices = geo.whole.getAttribute("position");
  const sway = Float32Array.from({ length: vertices.count }, (_, i) => Math.max(0, vertices.getY(i) - 2) * 0.23);
  geo.whole.setAttribute("aSway", new THREE.BufferAttribute(sway, 1));
  if (trees.some(({ d }) => isPine(d))) {
    geo.whole.setAttribute("aPine", pineCards(geo.whole, wood));
    geo.whole.setAttribute("aKind", new THREE.InstancedBufferAttribute(Float32Array.from(trees, ({ d }) => (isPine(d) ? 1 : 0)), 1));
  }
  const canopy = tag(new THREE.InstancedMesh(geo.whole, M.foliage, trees.length), "foliage");
  const stumpRadius = 0.24;
  const stumps = tag(new THREE.InstancedMesh(stumpGeo(stumpRadius, 0.42), nodeMat, trees.length), "foliage");
  canopy.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  stumps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  canopy.receiveShadow = stumps.receiveShadow = true;
  stumps.visible = false; // no draw until something has been felled
  let felled = 0;
  root.add(canopy, stumps);
  const matrix = new THREE.Object3D();
  const nodes = trees.map(({ d, x, y, z }, i) => {
    const size = d.tier >= 4 ? 1.9 : d.tier >= 2 ? 1.5 : 1;
    let fall = 0;
    let spent = false;
    col.circle(x, z, 0.4 * size, () => !spent);
    col.circle(x, z, stumpRadius * 1.2 * size, () => spent);
    const turn = rng(i + 33)() * Math.PI * 2;
    const growTree = (left: number, dt: number) => {
      const nextSpent = left <= 0;
      const nextFall = nextSpent ? Math.min(1, fall + dt * 2.1) : 0;
      if (dt && nextSpent === spent && nextFall === fall) return;
      if (nextSpent !== spent) stumps.visible = (felled += nextSpent ? 1 : -1) > 0;
      spent = nextSpent;
      fall = nextFall;
      matrix.position.set(x, y, z);
      matrix.rotation.set(0, turn, 0, "YXZ");
      matrix.scale.setScalar(spent ? size : 0);
      matrix.updateMatrix();
      stumps.setMatrixAt(i, matrix.matrix);
      stumps.instanceMatrix.needsUpdate = true;
      matrix.rotation.z = -Math.PI * 0.48 * fall * fall;
      matrix.scale.setScalar(fall === 1 ? 0 : size);
      matrix.updateMatrix();
      canopy.setMatrixAt(i, matrix.matrix);
      canopy.instanceMatrix.needsUpdate = true;
    };
    growTree(d.max, 0);
    return { ...d, x, y, z, mesh: canopy, growTree };
  });
  canopy.computeBoundingSphere();
  canopy.boundingSphere!.radius += geo.height * maxSize;
  stumps.boundingSphere = canopy.boundingSphere!.clone();
  return nodes;
}

/** nodeMat again, for the batch alone: one material drawn both ways would change its program back and forth every frame */
const batchMat = nodeMat.clone();

/** On Low, a land's stones and herbs share one draw. Trees already do, and a seam changes shape as it is struck. */
export function joinNodes(root: THREE.Object3D, nodes: readonly NodeDef[]) {
  if (!lowTier()) return;
  const loose = nodes.flatMap((n) => (n.seam || n.growTree ? [] : n.mesh.children)).filter((o): o is THREE.Mesh<THREE.BufferGeometry> => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
    return m === nodeMat || (m?.vertexColors && !m.map && !m.transparent && !m.metalness && m.color.getHex() === 0xffffff);
  });
  if (loose.length > 1) root.add(tag(new NodeBatch(loose, batchMat), "prop"));
}

/** Every node of a zone that has its position in the data (Hearthfen's are placed by hand). */
export function zoneNodes(M: Mats, root: THREE.Object3D, col: Colliders, zone: keyof typeof ZONES, groundAt: (x: number, z: number) => number): NodeDef[] {
  const out: NodeDef[] = [];
  const trees: { d: NodeData; x: number; y: number; z: number }[] = [];
  for (const d of NODE_DEFS) {
    if (d.zone !== zone || d.x === undefined || d.z === undefined) continue;
    const x = ZONES[zone].ox + d.x;
    const y = groundAt(x, d.z);
    if (d.kind === "wood") trees.push({ d, x, y, z: d.z });
    else out.push(makeNode(M, root, col, d, x, d.z, y));
  }
  joinNodes(root, out);
  out.push(...treeNodes(M, root, col, trees));
  return [...out, ...seamNodes(root, zone, groundAt, col)];
}
