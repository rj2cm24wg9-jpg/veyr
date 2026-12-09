import * as THREE from "three";
import { Batch } from "../src/game/engine/kit.ts";
import { Colliders } from "../src/game/world/collide.ts";
import { bevelledBox, buildVillageHouse } from "../src/game/world/village-kit.ts";
import { cottage } from "../src/game/world/props.ts";

const mats = Object.fromEntries([
  "plaster", "stone", "flat", "thatch", "shingle", "planksDark", "metal", "window", "planks",
].map((key) => [key, new THREE.MeshBasicMaterial({ vertexColors: true })]));
const placements = [
  [-12, -13, 6.2, 4.6, Math.PI / 2 + 0.25, { roof: "thatch", doorX: 1.2, seed: 1 }],
  [-11.5, 10, 7, 5, Math.PI / 2 - 0.08, { roof: "shingle", stoneGround: true, seed: 2, doorX: 0 }],
  [-18.5, -1, 5.4, 4.4, Math.PI / 2 + 0.15, { roof: "thatch", seed: 3 }],
  [-19, 16.5, 6, 4.6, Math.PI / 2 + 0.55, { roof: "thatch", seed: 4 }],
  [14.5, -7, 6, 4.8, -Math.PI / 2 - 0.12, { roof: "shingle", seed: 5 }],
  [20.5, 7.5, 5.2, 4.4, -Math.PI / 2 + 0.3, { roof: "thatch", seed: 6 }],
  [12, 19.5, 5.6, 4.4, Math.PI + 0.2, { roof: "thatch", seed: 8 }],
  [-8.5, 23, 4.2, 3.8, Math.PI - 0.4, { roof: "shingle", seed: 9, chimney: false }],
];

function timeGeometry(label, make) {
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) make();
  console.log(JSON.stringify({ label, per: +((performance.now() - t0) / 200).toFixed(4) }));
}
timeGeometry("extrude", () => bevelledBox(6, 2.7, 4.6, 0.1));
timeGeometry("box", () => new THREE.BoxGeometry(6, 2.7, 4.6));

function run(label, builder) {
  const batch = new Batch();
  const ctx = { batch, M: mats, col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
  const root = new THREE.Group();
  const t0 = performance.now();
  for (const [x, z, w, d, rot, spec] of placements) builder(ctx, x, z, w, d, rot, spec);
  const built = performance.now();
  batch.build(root);
  const ready = performance.now();
  let vertices = 0;
  root.traverse((o) => { if (o.isMesh) vertices += o.geometry.getAttribute("position").count; });
  return { label, buildMs: built - t0, batchMs: ready - built, readyMs: ready - t0, meshes: root.children.length, vertices };
}

function median(values) {
  const v = [...values].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)];
}
for (const [label, builder] of [["k1", (ctx, x, z, w, d, rot, spec) => buildVillageHouse(ctx, x, z, w, d, rot, spec)], ["batch1-cottage", (ctx, x, z, w, d, rot, spec) => cottage(ctx, x, z, w, d, rot, { ...spec, roof: spec.roof })]]) {
  const samples = Array.from({ length: 12 }, () => run(label, builder));
  const stable = samples.slice(2);
  console.log(JSON.stringify({ label, medianBuildMs: +median(stable.map((s) => s.buildMs)).toFixed(2), medianBatchMs: +median(stable.map((s) => s.batchMs)).toFixed(2), medianReadyMs: +median(stable.map((s) => s.readyMs)).toFixed(2), meshes: samples[0].meshes, vertices: samples[0].vertices }));
}
